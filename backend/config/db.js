const dns = require('node:dns');
const mongoose = require('mongoose');

/**
 * Remove any accidental MongoDB URI or credentials from error strings before logging.
 */
function sanitizeErrorMessage(message) {
  if (!message || typeof message !== 'string') {
    return 'Unknown database error';
  }
  return message.replace(/mongodb(\+srv)?:\/\/[^\s'"]+/gi, '[REDACTED_MONGO_URI]');
}

/**
 * Classify MongoDB connection errors into clear DNS, authentication, or network categories.
 */
function classifyMongoError(error) {
  const rawMessage = sanitizeErrorMessage(error?.message);
  const lower = rawMessage.toLowerCase();
  const code = String(error?.code || '').toUpperCase();

  // 1. DNS / SRV lookup errors
  if (
    lower.includes('querysrv') ||
    lower.includes('querytxt') ||
    code === 'ENOTFOUND' ||
    code === 'EREFUSED' ||
    (code === 'ECONNREFUSED' && lower.includes('srv')) ||
    lower.includes('getaddrinfo')
  ) {
    return {
      category: 'DNS',
      summary: `DNS resolution failed (${rawMessage}). Verify DNS servers (8.8.8.8 / 1.1.1.1) and cluster hostname.`,
    };
  }

  // 2. Authentication / credential errors
  if (
    lower.includes('authentication failed') ||
    lower.includes('bad auth') ||
    lower.includes('auth failed') ||
    error?.code === 18 ||
    error?.code === 8000 ||
    error?.codeName === 'AuthenticationFailed'
  ) {
    return {
      category: 'Authentication',
      summary:
        'MongoDB authentication failed. Verify the database username and password in backend/.env.',
    };
  }

  // 3. Network / TLS / IP allowlist errors
  if (
    error?.name === 'MongooseServerSelectionError' ||
    lower.includes('server selection') ||
    lower.includes('timed out') ||
    lower.includes('network') ||
    lower.includes('enetunreach') ||
    lower.includes('econnreset') ||
    lower.includes('ssl') ||
    lower.includes('tls')
  ) {
    return {
      category: 'Network',
      summary: `Network connection failed (${rawMessage}). Check internet connectivity and MongoDB Atlas IP Access List.`,
    };
  }

  return {
    category: 'Database',
    summary: rawMessage,
  };
}

/**
 * Connect to MongoDB using the MONGO_URI environment variable.
 * Explicitly sets Node.js DNS servers (8.8.8.8, 1.1.1.1) before mongoose.connect()
 * to avoid Windows querySrv ECONNREFUSED errors on default local resolvers.
 */
const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  // Guard against missing or placeholder connection strings
  if (!mongoUri || mongoUri === 'your_mongodb_connection_string') {
    console.warn(
      '[MongoDB] Connection skipped: MONGO_URI is not configured in backend/.env yet.'
    );
    return {
      connected: false,
      category: 'Configuration',
      message: 'MONGO_URI not configured in backend/.env',
    };
  }

  // Override DNS servers only on Windows (fixes local querySrv ECONNREFUSED) or when explicitly requested
  if (process.platform === 'win32' || process.env.FORCE_CUSTOM_DNS === 'true') {
    try {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      console.log('[MongoDB] DNS servers configured for SRV lookup: 8.8.8.8, 1.1.1.1');
    } catch (dnsError) {
      console.warn(
        `[MongoDB] Warning: Unable to override DNS servers (${sanitizeErrorMessage(
          dnsError.message
        )}).`
      );
    }
  }

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 8000,
    });

    console.log(`[MongoDB] Connected successfully: ${conn.connection.host}`);

    // Log runtime connection errors cleanly without exposing credentials
    mongoose.connection.on('error', (err) => {
      const classified = classifyMongoError(err);
      console.error(`[MongoDB] Runtime ${classified.category} error: ${classified.summary}`);
    });

    return {
      connected: true,
      host: conn.connection.host,
    };
  } catch (error) {
    const classified = classifyMongoError(error);
    console.error(`[MongoDB] ${classified.category} error: ${classified.summary}`);
    return {
      connected: false,
      category: classified.category,
      message: classified.summary,
    };
  }
};

module.exports = connectDB;
