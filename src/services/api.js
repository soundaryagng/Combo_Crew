// Centralized API request helper for ComboCrew frontend
// Reads base URL from Vite environment variable (never hardcoded in components)

const rawBaseUrl = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

if (!rawBaseUrl && import.meta.env.PROD) {
  console.error(
    '[ComboCrew] VITE_API_BASE_URL is not configured for this production build. Set it to your deployed backend URL ending in /api.'
  );
}

export const API_BASE_URL = rawBaseUrl || 'http://localhost:5000/api';

export class ApiError extends Error {
  constructor(message, status = 500, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

/**
 * Perform an HTTP JSON request against the ComboCrew Express backend.
 */
export async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;

  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  };

  let response;
  try {
    response = await fetch(url, config);
  } catch {
    throw new ApiError(
      'Unable to reach the ComboCrew backend server. Please verify the Express server is running.',
      0,
      { networkError: true }
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || (payload && payload.success === false)) {
    const message =
      payload?.message ||
      `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, payload);
  }

  return payload;
}

export async function checkBackendHealth() {
  return apiRequest('/health');
}
