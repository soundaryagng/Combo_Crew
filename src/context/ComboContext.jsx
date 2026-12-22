import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DEMO_GROUP_CONFIG,
  DEMO_MEMBERS,
  FOOD_CATEGORIES,
} from '../data/mockData';
import { checkBackendHealth } from '../services/api';
import { groupService } from '../services/groupService';
import { restaurantService } from '../services/restaurantService';
import { comboService } from '../services/comboService';
import { recommendationService } from '../services/recommendationService';
import { swiggyService } from '../services/swiggyService';
import {
  calculateBudgetAllocation,
  calculateMealBudgetPlan,
  normalizeBudgetLevel,
  normalizeMealType,
} from '../utils/budgetAllocation';
import { findCatalogueDishByName } from '../data/tamilNaduCatalogue';
import { resolveDishImage } from '../utils/dishImages';
import { checkStrictDietaryMatch } from '../utils/dietaryRules';

const ComboContext = createContext(null);
const SESSION_STORAGE_KEY = 'combocrew_group_session';
const BACKUP_SESSION_KEY = 'combocrew_user_backup_session';
const DEMO_MODE_KEY = 'combocrew_demo_mode';
const WORKFLOW_STORAGE_KEY = 'combocrew_workflow_state';

function readWorkflowFromStorage() {
  try {
    const raw = localStorage.getItem(WORKFLOW_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveWorkflowToStorage(state) {
  try {
    localStorage.setItem(WORKFLOW_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors safely
  }
}

const SAMPLE_STUDENT_NAMES = [
  'Ananya',
  'Rohan',
  'Kabir',
  'Vikram',
  'Meera',
  'Arjun',
  'Sneha',
  'Aditya',
  'Priya',
  'Dev',
  'Nisha',
  'Siddharth',
];

function toBackendDietary(val) {
  if (val === 'veg' || val === 'Veg') return 'Veg';
  if (val === 'non-veg' || val === 'Non-Veg') return 'Non-Veg';
  return 'Flexible';
}

function toFrontendDietary(val) {
  if (val === 'Veg' || val === 'veg') return 'veg';
  if (val === 'Non-Veg' || val === 'non-veg') return 'non-veg';
  return 'flexible';
}

function toBackendSpice(val) {
  if (val === 'Mild' || val === 'Medium' || val === 'Spicy') return val;
  if (val === 'Extra Spicy') return 'Spicy';
  return 'Medium';
}

function normalizeMemberFromBackend(m, idx = 0) {
  return {
    id: m._id || m.id || `member-${idx + 1}`,
    _id: m._id || null,
    name: m.name || `Student ${idx + 1}`,
    dietary: toFrontendDietary(m.dietaryPreference || m.dietary),
    dietaryPreference: toBackendDietary(m.dietaryPreference || m.dietary),
    categories:
      Array.isArray(m.preferredFoodCategories) && m.preferredFoodCategories.length > 0
        ? m.preferredFoodCategories
        : [FOOD_CATEGORIES[idx % FOOD_CATEGORIES.length]],
    preferredMainDishes: Array.isArray(m.preferredMainDishes)
      ? m.preferredMainDishes
      : [],
    budget: Number(m.individualBudget ?? m.budget ?? 200),
    spice: toBackendSpice(m.spicePreference || m.spice),
    allergies: Array.isArray(m.allergies) ? m.allergies : [],
    excludedIngredients: Array.isArray(m.excludedIngredients)
      ? m.excludedIngredients
      : [],
    assignedDish: m.assignedDish || null,
  };
}

function toBackendMemberPayload(m) {
  return {
    name: String(m.name || '').trim(),
    dietaryPreference: toBackendDietary(m.dietaryPreference || m.dietary),
    preferredFoodCategories: Array.isArray(m.categories) ? m.categories : [],
    preferredMainDishes: Array.isArray(m.preferredMainDishes)
      ? m.preferredMainDishes
      : [],
    individualBudget: Number(m.budget ?? m.individualBudget ?? 0),
    spicePreference: toBackendSpice(m.spice || m.spicePreference),
    allergies: Array.isArray(m.allergies) ? m.allergies : [],
    excludedIngredients: Array.isArray(m.excludedIngredients)
      ? m.excludedIngredients
      : [],
  };
}

function buildMembersFromConfig(config, existingMembers = []) {
  const targetCount = config.memberCount;
  const perPersonBudget = Math.max(
    100,
    Math.round(Number(config.totalBudget || 1200) / targetCount)
  );

  const dietaryQueue = [];
  if (config.mealType === 'veg') {
    for (let i = 0; i < targetCount; i += 1) dietaryQueue.push('veg');
  } else if (config.mealType === 'non-veg') {
    for (let i = 0; i < targetCount; i += 1) dietaryQueue.push('non-veg');
  } else {
    for (let i = 0; i < config.vegCount; i += 1) dietaryQueue.push('veg');
    for (let i = 0; i < config.nonVegCount; i += 1) dietaryQueue.push('non-veg');
    for (let i = 0; i < config.flexCount; i += 1) dietaryQueue.push('flexible');
    while (dietaryQueue.length < targetCount) dietaryQueue.push('flexible');
  }

  const nextMembers = [];
  for (let i = 0; i < targetCount; i += 1) {
    const existing = existingMembers[i];
    const assignedDietary = dietaryQueue[i] || 'flexible';
    if (existing) {
      nextMembers.push({
        ...existing,
        dietary: assignedDietary,
        dietaryPreference: toBackendDietary(assignedDietary),
        budget: existing.budget || perPersonBudget,
      });
    } else {
      nextMembers.push({
        id: `local-${Date.now()}-${i + 1}`,
        name: SAMPLE_STUDENT_NAMES[i] || `Student ${i + 1}`,
        dietary: assignedDietary,
        dietaryPreference: toBackendDietary(assignedDietary),
        categories: [FOOD_CATEGORIES[i % FOOD_CATEGORIES.length]],
        budget: perPersonBudget,
        spice: 'Medium',
        allergies: [],
        excludedIngredients: [],
        assignedDish: null,
      });
    }
  }
  return nextMembers;
}

function deriveGroupCounts(memberList) {
  const vegCount = memberList.filter((m) => m.dietary === 'veg').length;
  const nonVegCount = memberList.filter((m) => m.dietary === 'non-veg').length;
  const flexCount = memberList.filter((m) => m.dietary === 'flexible').length;
  let mealType = 'mixed';
  if (vegCount === memberList.length) mealType = 'veg';
  else if (nonVegCount === memberList.length) mealType = 'non-veg';

  return {
    memberCount: memberList.length,
    mealType,
    vegCount,
    nonVegCount,
    flexCount,
  };
}

function saveSessionToStorage(groupId, groupCode) {
  try {
    if (!groupId) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ groupId, groupCode })
    );
  } catch {
    // Ignore storage quota issues safely
  }
}

function readSessionFromStorage() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function ComboProvider({ children }) {
  // Backend session identifiers
  const [groupId, setGroupId] = useState(null);
  const [groupCode, setGroupCode] = useState(null);
  const [isDemoMode, setIsDemoMode] = useState(() => {
    try {
      return localStorage.getItem(DEMO_MODE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [hasSavedUserBackup, setHasSavedUserBackup] = useState(() => {
    try {
      return Boolean(localStorage.getItem(BACKUP_SESSION_KEY));
    } catch {
      return false;
    }
  });

  // Group & Members state
  const [groupConfig, setGroupConfig] = useState({
    ...DEMO_GROUP_CONFIG,
    createdBy: DEMO_MEMBERS[0].name,
    status: 'Draft',
  });
  const [members, setMembers] = useState(() =>
    DEMO_MEMBERS.map((m, idx) => normalizeMemberFromBackend(m, idx))
  );

  // Restaurants, Menu & Combos from backend
  const [restaurants, setRestaurants] = useState([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState(null);
  const [restaurantMenu, setRestaurantMenu] = useState({
    available: [],
    unavailable: [],
  });
  const [combos, setCombos] = useState([]);
  const [selectedComboId, setSelectedComboId] = useState(null);
  const [estimatedTotal, setEstimatedTotal] = useState(0);

  // Authoritative Order Confirmation & Lock state (hydrated from MongoDB)
  const [orderStatus, setOrderStatus] = useState('EDITABLE');
  const [editStatus, setEditStatus] = useState('OPEN');
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [confirmingOrder, setConfirmingOrder] = useState(false);
  const confirmInFlightRef = useRef(false);

  // Stage 2.5 Smart Recommendations state
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationDiagnostics, setRecommendationDiagnostics] = useState(null);
  const [recommendationRestaurant, setRecommendationRestaurant] = useState(null);

  // Connected Workflow State (Group Setup -> Complete Group Combos -> Customize Platter)
  const [workflow, setWorkflow] = useState(() => {
    const saved = readWorkflowFromStorage();
    return (
      saved || {
        workflowGroupId: null,
        mealType: 'Lunch',
        selectedMainDishes: {},
        selectedCompleteCombo: null,
        selectedVegCombo: null,
        selectedNonVegCombo: null,
        memberPlatters: [],
        sharedExtras: [],
        originalComboTotal: 0,
        customVegItems: [],
        customNonVegItems: [],
        extraItems: [],
        previousTotal: null,
      }
    );
  });

  useEffect(() => {
    saveWorkflowToStorage(workflow);
  }, [workflow]);

  // Stage 2.6 Swiggy MCP capability & fallback state
  const [swiggyMcp, setSwiggyMcp] = useState({
    checked: false,
    configured: false,
    available: false,
    reason: 'Checking Swiggy MCP availability...',
    tools: [],
    supported: {},
    unsupported: [
      'Live Swiggy Checkout',
      'Payment & Split Payment Processing',
      'Real Order Placement / Delivery Dispatch',
    ],
    fallbackActive: true,
    mcpRestaurants: [],
    loading: false,
    error: null,
  });

  // Backend status, loading, error, and warning states
  const [backendStatus, setBackendStatus] = useState({
    checked: false,
    reachable: false,
    databaseConnected: false,
    message: '',
  });
  const [loading, setLoading] = useState({
    group: false,
    restaurants: false,
    menu: false,
    combos: false,
    recommendations: false,
    saving: false,
  });
  const [errors, setErrors] = useState({
    group: null,
    restaurants: null,
    menu: null,
    combos: null,
    recommendations: null,
    action: null,
  });
  const [dietaryWarning, setDietaryWarning] = useState(null);
  const [allergenWarning, setAllergenWarning] = useState(null);
  const [successNotice, setSuccessNotice] = useState(null);

  const applyBackendGroup = useCallback((groupDoc) => {
    if (!groupDoc) return;

    const normalizedMembers = (groupDoc.members || []).map((m, idx) =>
      normalizeMemberFromBackend(m, idx)
    );
    const counts = deriveGroupCounts(normalizedMembers);

    setGroupId(groupDoc._id);
    setGroupCode(groupDoc.groupCode);
    saveSessionToStorage(groupDoc._id, groupDoc.groupCode);

    const mealTime = normalizeMealType(groupDoc.mealType);
    const budgetLevel = normalizeBudgetLevel(groupDoc.budgetLevel);

    setGroupConfig({
      groupName: groupDoc.groupName,
      createdBy: groupDoc.createdBy,
      totalBudget: groupDoc.totalBudget,
      mealTime,
      budgetLevel,
      status: groupDoc.status || 'Draft',
      ...counts,
      memberCount: groupDoc.totalMembers || normalizedMembers.length,
    });
    setMembers(normalizedMembers);
    setEstimatedTotal(groupDoc.estimatedTotal || 0);

    // Hydrate authoritative MongoDB order confirmation & lock state
    const docOrderStatus =
      groupDoc.orderStatus === 'CONFIRMED' || groupDoc.status === 'CONFIRMED'
        ? 'CONFIRMED'
        : 'EDITABLE';
    const docEditStatus =
      groupDoc.editStatus === 'LOCKED' || docOrderStatus === 'CONFIRMED'
        ? 'LOCKED'
        : 'OPEN';
    setOrderStatus(docOrderStatus);
    setEditStatus(docEditStatus);
    setConfirmedOrder(groupDoc.confirmedOrder || null);

    // Synchronize workflow state with saved MongoDB group without dropping in-progress local edits
    setWorkflow((prev) => {
      const isDifferentGroup =
        Boolean(prev.workflowGroupId) && String(prev.workflowGroupId) !== String(groupDoc._id);

      const nextSelectedDishes = isDifferentGroup ? {} : { ...(prev.selectedMainDishes || {}) };

      // Hydrate preferredMainDishes saved on MongoDB back into catalogue IDs for each member
      normalizedMembers.forEach((m) => {
        const hasLocal =
          Array.isArray(nextSelectedDishes[m.id]) && nextSelectedDishes[m.id].length > 0;
        if (!hasLocal && Array.isArray(m.preferredMainDishes) && m.preferredMainDishes.length > 0) {
          const dietLabel = m.dietary === 'non-veg' ? 'Non-Veg' : 'Veg';
          const hydratedIds = m.preferredMainDishes
            .map((name) => {
              const cat = findCatalogueDishByName(mealTime, name, dietLabel);
              return cat ? cat.id : null;
            })
            .filter(Boolean);
          if (hydratedIds.length > 0) {
            nextSelectedDishes[m.id] = hydratedIds;
          }
        }
      });

      const savedPlatter = groupDoc.platterCustomization;
      const shouldHydratePlatter =
        savedPlatter &&
        Array.isArray(savedPlatter.memberPlatters) &&
        savedPlatter.memberPlatters.length > 0 &&
        (isDifferentGroup || !prev.memberPlatters || prev.memberPlatters.length === 0);

      if (shouldHydratePlatter) {
        const hydratedPlatters = savedPlatter.memberPlatters.map((p) => {
          const mDoc = normalizedMembers.find(
            (m) => String(m.id) === String(p.memberId) || m.name === p.memberName
          );
          const enrich = (i) => ({
            ...i,
            menuItemId: String(i.menuItemId),
            originalMenuItemId: i.originalMenuItemId ? String(i.originalMenuItemId) : String(i.menuItemId),
            imageUrl: resolveDishImage(i),
          });
          return {
            ...p,
            memberId: mDoc?.id || p.memberId,
            dietary: mDoc?.dietary || (p.dietaryPreference === 'Non-Veg' ? 'non-veg' : 'veg'),
            allergies: mDoc?.allergies || [],
            excludedIngredients: mDoc?.excludedIngredients || [],
            individualBudget: mDoc?.budget || 0,
            mainItems: (p.mainItems || []).map(enrich),
            sideItems: (p.sideItems || []).map(enrich),
            extraItems: (p.extraItems || []).map(enrich),
          };
        });

        const restIdStr = savedPlatter.restaurantId ? String(savedPlatter.restaurantId) : null;
        return {
          ...prev,
          workflowGroupId: String(groupDoc._id),
          mealType: mealTime,
          selectedMainDishes: nextSelectedDishes,
          selectedCompleteCombo: savedPlatter.selectedCompleteCombo
            ? {
                ...savedPlatter.selectedCompleteCombo,
                restaurantId: restIdStr,
                restaurantName: savedPlatter.restaurantName || '',
                mealType: savedPlatter.mealType || mealTime,
                totalPrice: Number(savedPlatter.selectedCompleteCombo.originalTotal || 0),
              }
            : null,
          selectedVegCombo: savedPlatter.selectedVegCombo
            ? {
                ...savedPlatter.selectedVegCombo,
                restaurantId: restIdStr,
                restaurantName: savedPlatter.restaurantName || '',
                totalPrice: savedPlatter.selectedVegCombo.originalTotal || 0,
              }
            : null,
          selectedNonVegCombo: savedPlatter.selectedNonVegCombo
            ? {
                ...savedPlatter.selectedNonVegCombo,
                restaurantId: restIdStr,
                restaurantName: savedPlatter.restaurantName || '',
                totalPrice: savedPlatter.selectedNonVegCombo.originalTotal || 0,
              }
            : null,
          memberPlatters: hydratedPlatters,
          sharedExtras: (savedPlatter.sharedExtras || []).map((i) => ({
            ...i,
            menuItemId: String(i.menuItemId),
            imageUrl: resolveDishImage(i),
          })),
          originalComboTotal: Number(savedPlatter.pricing?.originalComboTotal || 0),
        };
      }

      if (isDifferentGroup) {
        return {
          workflowGroupId: String(groupDoc._id),
          mealType: mealTime,
          selectedMainDishes: nextSelectedDishes,
          selectedCompleteCombo: null,
          selectedVegCombo: null,
          selectedNonVegCombo: null,
          memberPlatters: [],
          sharedExtras: [],
          originalComboTotal: 0,
          customVegItems: [],
          customNonVegItems: [],
          extraItems: [],
          previousTotal: null,
        };
      }

      return {
        ...prev,
        workflowGroupId: String(groupDoc._id),
        mealType: mealTime,
        selectedMainDishes: nextSelectedDishes,
      };
    });

    const restId =
      typeof groupDoc.selectedRestaurant === 'object' &&
      groupDoc.selectedRestaurant !== null
        ? groupDoc.selectedRestaurant._id
        : groupDoc.selectedRestaurant;

    const comboId =
      typeof groupDoc.selectedCombo === 'object' &&
      groupDoc.selectedCombo !== null
        ? groupDoc.selectedCombo._id
        : groupDoc.selectedCombo;

    setSelectedRestaurantId(restId || null);
    setSelectedComboId(comboId || null);
  }, []);

  const refreshBackendHealth = useCallback(async () => {
    try {
      const health = await checkBackendHealth();
      setBackendStatus({
        checked: true,
        reachable: true,
        databaseConnected: health.database === 'connected',
        message: health.databaseDetails || '',
      });
      return health;
    } catch (err) {
      setBackendStatus({
        checked: true,
        reachable: false,
        databaseConnected: false,
        message: err.message,
      });
      return null;
    }
  }, []);

  const refreshSwiggyMcpStatus = useCallback(async () => {
    setSwiggyMcp((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await swiggyService.getMcpStatus();
      const status = res.data || {};
      setSwiggyMcp((prev) => ({
        ...prev,
        checked: true,
        configured: Boolean(status.configured),
        available: Boolean(status.available),
        reason: status.reason || '',
        tools: status.tools || [],
        supported: status.supported || {},
        unsupported: status.unsupported || prev.unsupported,
        fallbackActive: status.fallbackActive !== false,
        loading: false,
        error: null,
      }));
      return status;
    } catch (err) {
      setSwiggyMcp((prev) => ({
        ...prev,
        checked: true,
        available: false,
        fallbackActive: true,
        loading: false,
        error: err.message,
        reason: `Unable to check Swiggy MCP: ${err.message}`,
      }));
      return null;
    }
  }, []);

  const fetchRestaurants = useCallback(async () => {
    setLoading((prev) => ({ ...prev, restaurants: true }));
    setErrors((prev) => ({ ...prev, restaurants: null }));
    try {
      const res = await restaurantService.getActiveRestaurants();
      const list = res.data || [];
      setRestaurants(list);
      return { ok: true, data: list };
    } catch (err) {
      setErrors((prev) => ({ ...prev, restaurants: err.message }));
      return { ok: false, message: err.message };
    } finally {
      setLoading((prev) => ({ ...prev, restaurants: false }));
    }
  }, []);

  const fetchCombos = useCallback(async () => {
    setLoading((prev) => ({ ...prev, combos: true }));
    setErrors((prev) => ({ ...prev, combos: null }));
    try {
      const res = await comboService.getAvailableCombos();
      const list = res.data || [];
      setCombos(list);
      return { ok: true, data: list };
    } catch (err) {
      setErrors((prev) => ({ ...prev, combos: err.message }));
      return { ok: false, message: err.message };
    } finally {
      setLoading((prev) => ({ ...prev, combos: false }));
    }
  }, []);

  const fetchRestaurantMenu = useCallback(async (restId) => {
    if (!restId) {
      setRestaurantMenu({ available: [], unavailable: [] });
      return { ok: true, available: [], unavailable: [] };
    }
    setLoading((prev) => ({ ...prev, menu: true }));
    setErrors((prev) => ({ ...prev, menu: null }));
    try {
      const res = await restaurantService.getRestaurantMenu(restId, {
        includeUnavailable: true,
      });
      const available = res.data || [];
      const unavailable = res.unavailableItems || [];
      setRestaurantMenu({ available, unavailable });
      return { ok: true, available, unavailable };
    } catch (err) {
      setErrors((prev) => ({ ...prev, menu: err.message }));
      return { ok: false, message: err.message };
    } finally {
      setLoading((prev) => ({ ...prev, menu: false }));
    }
  }, []);

  const fetchGroupById = useCallback(
    async (id) => {
      if (!id) return { ok: false };
      setLoading((prev) => ({ ...prev, group: true }));
      setErrors((prev) => ({ ...prev, group: null }));
      try {
        const res = await groupService.getGroupById(id);
        applyBackendGroup(res.data);
        return { ok: true, data: res.data };
      } catch (err) {
        if (err.status === 404 || err.status === 400) {
          saveSessionToStorage(null, null);
          setGroupId(null);
          setGroupCode(null);
          setErrors((prev) => ({
            ...prev,
            group:
              'Previously saved group session was not found on the server. Please create a new group.',
          }));
        } else {
          setErrors((prev) => ({ ...prev, group: err.message }));
        }
        return { ok: false, message: err.message };
      } finally {
        setLoading((prev) => ({ ...prev, group: false }));
      }
    },
    [applyBackendGroup]
  );

  // Initial hydration on mount: check backend health, Swiggy MCP, restore saved group, load restaurants & combos
  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.all([refreshBackendHealth(), refreshSwiggyMcpStatus()]);
      const saved = readSessionFromStorage();
      if (active && saved?.groupId) {
        await fetchGroupById(saved.groupId);
      }
      if (active) {
        await Promise.all([fetchRestaurants(), fetchCombos()]);
      }
    })();
    return () => {
      active = false;
    };
  }, [
    refreshBackendHealth,
    refreshSwiggyMcpStatus,
    fetchGroupById,
    fetchRestaurants,
    fetchCombos,
  ]);

  // Keep selectedRestaurant's menu loaded whenever selectedRestaurantId changes
  useEffect(() => {
    let active = true;
    if (!selectedRestaurantId) return () => { active = false; };
    Promise.resolve().then(() => {
      if (active) fetchRestaurantMenu(selectedRestaurantId);
    });
    return () => {
      active = false;
    };
  }, [selectedRestaurantId, fetchRestaurantMenu]);

  const selectedRestaurant = useMemo(
    () => restaurants.find((r) => r._id === selectedRestaurantId) || null,
    [restaurants, selectedRestaurantId]
  );

  const selectedCombo = useMemo(
    () => combos.find((c) => c._id === selectedComboId) || null,
    [combos, selectedComboId]
  );

  /**
   * Task 2: Create a new group in MongoDB via POST /api/groups
   */
  const createGroupOnBackend = async (formConfig) => {
    setLoading((prev) => ({ ...prev, saving: true }));
    setErrors((prev) => ({ ...prev, action: null, group: null }));
    setSuccessNotice(null);

    try {
      const commonGroupBudget = Number(formConfig.totalBudget) || 0;
      const rawMembers =
        Array.isArray(formConfig.members) && formConfig.members.length > 0
          ? formConfig.members.map((m, idx) => ({
              id: m.id || `local-${Date.now()}-${idx + 1}`,
              name: String(m.name || '').trim(),
              dietary: toFrontendDietary(m.dietary || m.dietaryPreference),
              dietaryPreference: toBackendDietary(
                m.dietaryPreference || m.dietary
              ),
              categories: Array.isArray(m.categories) ? m.categories : [],
              spice: toBackendSpice(m.spice || m.spicePreference),
              allergies: Array.isArray(m.allergies) ? m.allergies : [],
              excludedIngredients: Array.isArray(m.excludedIngredients)
                ? m.excludedIngredients
                : [],
              assignedDish: null,
            }))
          : buildMembersFromConfig(formConfig, []);

      const selectedMeal = normalizeMealType(formConfig.mealTime || workflow.mealType);
      const selectedLevel = normalizeBudgetLevel(formConfig.budgetLevel);

      // Derive meal-aware proportional allocations from meal type + budget level
      const plan = formConfig.budgetLevel
        ? calculateMealBudgetPlan(rawMembers, selectedMeal, selectedLevel)
        : calculateBudgetAllocation(rawMembers, commonGroupBudget, selectedMeal);

      const preparedMembers = plan.members.map((m) => ({
        ...m,
        budget: m.allocatedBudget,
      }));

      const payload = {
        groupName: formConfig.groupName.trim(),
        createdBy:
          (formConfig.createdBy && formConfig.createdBy.trim()) ||
          preparedMembers[0]?.name ||
          'Group Creator',
        totalMembers: Number(formConfig.memberCount) || preparedMembers.length,
        totalBudget: plan.totalBudget,
        mealType: selectedMeal,
        budgetLevel: selectedLevel,
        members: preparedMembers.map(toBackendMemberPayload),
        status: 'Draft',
      };

      const res = await groupService.createGroup(payload);
      // Clear stale workflow selections from any previous group before applying the new group
      setWorkflow({
        workflowGroupId: String(res.data._id),
        mealType: selectedMeal,
        selectedMainDishes: {},
        selectedCompleteCombo: null,
        selectedVegCombo: null,
        selectedNonVegCombo: null,
        memberPlatters: [],
        sharedExtras: [],
        originalComboTotal: 0,
        customVegItems: [],
        customNonVegItems: [],
        extraItems: [],
        previousTotal: null,
      });
      applyBackendGroup(res.data);
      const msg = `Group "${res.data.groupName}" created! Code: ${res.data.groupCode}`;
      setSuccessNotice(msg);
      return { ok: true, data: res.data, message: msg };
    } catch (err) {
      setErrors((prev) => ({ ...prev, action: err.message }));
      return { ok: false, message: err.message };
    } finally {
      setLoading((prev) => ({ ...prev, saving: false }));
    }
  };

  /**
   * Task 3: Update local member state and persist all preferences to MongoDB
   */
  const updateMemberLocal = (memberId, patch) => {
    setMembers((prev) => {
      const updated = prev.map((m) =>
        m.id === memberId ? { ...m, ...patch } : m
      );
      const counts = deriveGroupCounts(updated);
      setGroupConfig((cfg) => ({ ...cfg, ...counts }));
      if (patch && (patch.dietary !== undefined || patch.dietaryPreference !== undefined)) {
        const allocation = calculateBudgetAllocation(
          updated,
          Number(groupConfig.totalBudget) || 0,
          groupConfig.mealTime || workflow.mealType
        );
        return allocation.members.map((m) => ({
          ...m,
          budget: m.allocatedBudget,
        }));
      }
      return updated;
    });
  };

  const savePreferencesToBackend = async (overrideMembers = null) => {
    if (!groupId) {
      const msg = 'Please create and save a group on Step 1 before saving preferences.';
      setErrors((prev) => ({ ...prev, action: msg }));
      return { ok: false, message: msg };
    }

    setLoading((prev) => ({ ...prev, saving: true }));
    setErrors((prev) => ({ ...prev, action: null }));
    setSuccessNotice(null);

    try {
      const targetMembers = overrideMembers || members;
      const selectedMeal = normalizeMealType(
        groupConfig.mealTime || workflow.mealType
      );
      const selectedLevel = normalizeBudgetLevel(groupConfig.budgetLevel);
      const commonGroupBudget = Number(groupConfig.totalBudget) || 0;
      const allocation = calculateBudgetAllocation(
        targetMembers,
        commonGroupBudget,
        selectedMeal
      );
      const syncedMembers = allocation.members.map((m) => ({
        ...m,
        budget: m.allocatedBudget,
      }));
      const res = await groupService.updateGroup(groupId, {
        groupName: groupConfig.groupName,
        totalBudget: allocation.totalBudget,
        mealType: selectedMeal,
        budgetLevel: selectedLevel,
        totalMembers: syncedMembers.length,
        members: syncedMembers.map(toBackendMemberPayload),
        status: 'Preferences Ready',
      });
      applyBackendGroup(res.data);
      setSuccessNotice('Member preferences saved.');
      return { ok: true, data: res.data };
    } catch (err) {
      setErrors((prev) => ({ ...prev, action: err.message }));
      return { ok: false, message: err.message };
    } finally {
      setLoading((prev) => ({ ...prev, saving: false }));
    }
  };

  const addMemberOnBackend = async () => {
    if (members.length >= 12) return { ok: false, message: 'Maximum 12 members allowed.' };

    const newIdx = members.length;
    const defaultDietary =
      groupConfig.mealType === 'veg'
        ? 'veg'
        : groupConfig.mealType === 'non-veg'
        ? 'non-veg'
        : 'flexible';

    const newMember = {
      name: SAMPLE_STUDENT_NAMES[newIdx] || `Student ${newIdx + 1}`,
      dietaryPreference: toBackendDietary(defaultDietary),
      preferredFoodCategories: [FOOD_CATEGORIES[newIdx % FOOD_CATEGORIES.length]],
      individualBudget: Math.max(
        100,
        Math.round(groupConfig.totalBudget / (members.length + 1))
      ),
      spicePreference: 'Medium',
      allergies: [],
      excludedIngredients: [],
    };

    if (!groupId) {
      const localMember = normalizeMemberFromBackend(newMember, newIdx);
      const updated = [...members, localMember];
      setMembers(updated);
      setGroupConfig((prev) => ({ ...prev, ...deriveGroupCounts(updated) }));
      return { ok: true };
    }

    setLoading((prev) => ({ ...prev, saving: true }));
    setErrors((prev) => ({ ...prev, action: null }));
    try {
      const res = await groupService.addMember(groupId, newMember);
      applyBackendGroup(res.data);
      setSuccessNotice(`Added ${newMember.name} to the group.`);
      return { ok: true, data: res.data };
    } catch (err) {
      setErrors((prev) => ({ ...prev, action: err.message }));
      return { ok: false, message: err.message };
    } finally {
      setLoading((prev) => ({ ...prev, saving: false }));
    }
  };

  const removeMemberOnBackend = async (memberId) => {
    if (members.length <= 2) {
      const msg = 'A group must have at least 2 members.';
      setErrors((prev) => ({ ...prev, action: msg }));
      return { ok: false, message: msg };
    }

    if (!groupId) {
      const updated = members.filter((m) => m.id !== memberId);
      setMembers(updated);
      setGroupConfig((prev) => ({ ...prev, ...deriveGroupCounts(updated) }));
      return { ok: true };
    }

    setLoading((prev) => ({ ...prev, saving: true }));
    setErrors((prev) => ({ ...prev, action: null }));
    try {
      const res = await groupService.removeMember(groupId, memberId);
      applyBackendGroup(res.data);
      setSuccessNotice('Member removed from group.');
      return { ok: true, data: res.data };
    } catch (err) {
      setErrors((prev) => ({ ...prev, action: err.message }));
      return { ok: false, message: err.message };
    } finally {
      setLoading((prev) => ({ ...prev, saving: false }));
    }
  };

  /**
   * Task 4: Seed sample restaurants & combos in development when DB is empty
   */
  const seedDemoRestaurantsAndCombos = async () => {
    setLoading((prev) => ({ ...prev, saving: true }));
    setErrors((prev) => ({ ...prev, action: null, restaurants: null, combos: null }));
    try {
      await restaurantService.seedDemoRestaurants();
      await Promise.all([fetchRestaurants(), fetchCombos()]);
      setSuccessNotice(
        'Sample development restaurants and combos added to MongoDB.'
      );
      return { ok: true };
    } catch (err) {
      setErrors((prev) => ({ ...prev, action: err.message }));
      return { ok: false, message: err.message };
    } finally {
      setLoading((prev) => ({ ...prev, saving: false }));
    }
  };

  const selectRestaurant = async (restId) => {
    setSelectedRestaurantId(restId);
    setRecommendations([]);
    setRecommendationDiagnostics(null);
    setErrors((prev) => ({ ...prev, recommendations: null }));
    if (restId) {
      await fetchRestaurantMenu(restId);
    }
  };

  /**
   * Stage 2.5: Generate up to 3 Smart Combo Recommendations from backend
   */
  const generateSmartRecommendations = useCallback(
    async (restaurantIdOverride = null) => {
      const targetRestId = restaurantIdOverride || selectedRestaurantId;
      if (!groupId) {
        const msg = 'Please create and save your group on Step 1 before generating smart recommendations.';
        setErrors((prev) => ({ ...prev, recommendations: msg }));
        return { ok: false, message: msg };
      }
      if (!targetRestId) {
        const msg = 'Please select a restaurant first to generate smart recommendations.';
        setErrors((prev) => ({ ...prev, recommendations: msg }));
        return { ok: false, message: msg };
      }

      setLoading((prev) => ({ ...prev, recommendations: true }));
      setErrors((prev) => ({ ...prev, recommendations: null }));
      setRecommendationDiagnostics(null);

      try {
        const res = await recommendationService.generateRecommendations({
          groupId,
          restaurantId: targetRestId,
        });
        const data = res.data || {};
        setRecommendations(data.recommendations || []);
        setRecommendationDiagnostics(data.diagnostics || null);
        setRecommendationRestaurant(data.restaurant || null);
        return { ok: true, data };
      } catch (err) {
        setRecommendations([]);
        setRecommendationDiagnostics(err.data?.diagnostics || null);
        setErrors((prev) => ({ ...prev, recommendations: err.message }));
        return { ok: false, message: err.message };
      } finally {
        setLoading((prev) => ({ ...prev, recommendations: false }));
      }
    },
    [groupId, selectedRestaurantId]
  );

  /**
   * Stage 2.5: Apply a selected Smart Recommendation to the Group via POST /api/recommendations/customize
   */
  const applyRecommendationToGroup = async (rec, restaurantIdOverride = null) => {
    const targetRestId =
      restaurantIdOverride ||
      recommendationRestaurant?._id ||
      selectedRestaurantId;

    if (!groupId || !targetRestId) {
      const msg = 'A saved group and selected restaurant are required.';
      setErrors((prev) => ({ ...prev, action: msg }));
      return { ok: false, message: msg };
    }

    setLoading((prev) => ({ ...prev, saving: true }));
    setErrors((prev) => ({ ...prev, action: null }));
    setDietaryWarning(null);
    setAllergenWarning(null);

    try {
      const assignments = (rec.memberAssignments || []).map((a) => ({
        memberId: a.memberId,
        menuItemId: a.menuItemId,
      }));
      const res = await recommendationService.customizeRecommendation({
        groupId,
        restaurantId: targetRestId,
        assignments,
      });
      applyBackendGroup(res.data);
      if (res.allergenWarnings?.length > 0) {
        setAllergenWarning(res.allergenWarnings[0]);
      }
      setSuccessNotice(`Selected "${rec.type}" smart combo for ${res.data.groupName}.`);
      return { ok: true, data: res.data };
    } catch (err) {
      setErrors((prev) => ({ ...prev, action: err.message }));
      return { ok: false, message: err.message };
    } finally {
      setLoading((prev) => ({ ...prev, saving: false }));
    }
  };

  /**
   * Task 5: Select a combo and persist selectedRestaurant + selectedCombo to the Group
   */
  const selectComboForGroup = async (combo) => {
    const comboRestId =
      typeof combo.restaurant === 'object' && combo.restaurant !== null
        ? combo.restaurant._id
        : combo.restaurant;

    if (!groupId) {
      const msg =
        'No saved MongoDB group active. Please create a group on Step 1 first.';
      setErrors((prev) => ({ ...prev, action: msg }));
      return { ok: false, message: msg };
    }

    setLoading((prev) => ({ ...prev, saving: true }));
    setErrors((prev) => ({ ...prev, action: null }));
    setDietaryWarning(null);
    setAllergenWarning(null);

    try {
      const res = await groupService.updateGroup(groupId, {
        selectedRestaurant: comboRestId,
        selectedCombo: combo._id,
        status: 'Combo Selected',
      });
      applyBackendGroup(res.data);
      setSuccessNotice(`Selected "${combo.comboName}" for ${res.data.groupName}.`);
      return { ok: true, data: res.data };
    } catch (err) {
      setErrors((prev) => ({ ...prev, action: err.message }));
      return { ok: false, message: err.message, data: err.data };
    } finally {
      setLoading((prev) => ({ ...prev, saving: false }));
    }
  };

  /**
   * Task 6: Replace a member's dish via backend revalidation
   */
  const replaceMemberDish = async (memberId, menuItemId) => {
    if (!groupId) {
      return { ok: false, reason: 'Please create a group first.' };
    }

    setLoading((prev) => ({ ...prev, saving: true }));
    setDietaryWarning(null);
    setAllergenWarning(null);
    setErrors((prev) => ({ ...prev, action: null }));

    try {
      const res = await recommendationService.customizeRecommendation({
        groupId,
        restaurantId: selectedRestaurantId,
        memberId,
        menuItemId,
      });
      applyBackendGroup(res.data);
      if (res.allergenWarnings?.length > 0) {
        setAllergenWarning(res.allergenWarnings[0]);
      }
      setSuccessNotice(res.message);
      return {
        ok: true,
        allergenWarning: res.allergenWarnings?.[0] || null,
        pricing: res.pricing || null,
      };
    } catch (err) {
      setDietaryWarning(err.message);
      return { ok: false, reason: err.message, data: err.data };
    } finally {
      setLoading((prev) => ({ ...prev, saving: false }));
    }
  };

  const clearGroupSession = () => {
    saveSessionToStorage(null, null);
    try {
      localStorage.removeItem(DEMO_MODE_KEY);
      localStorage.removeItem(BACKUP_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
    setIsDemoMode(false);
    setHasSavedUserBackup(false);
    setGroupId(null);
    setGroupCode(null);
    setSelectedRestaurantId(null);
    setRestaurantMenu({ available: [], unavailable: [] });
    setSelectedComboId(null);
    setRecommendations([]);
    setRecommendationDiagnostics(null);
    setEstimatedTotal(0);
    setOrderStatus('EDITABLE');
    setEditStatus('OPEN');
    setConfirmedOrder(null);
    setConfirmingOrder(false);
    confirmInFlightRef.current = false;
    setGroupConfig({
      ...DEMO_GROUP_CONFIG,
      createdBy: DEMO_MEMBERS[0].name,
      status: 'Draft',
    });
    setMembers(DEMO_MEMBERS.map((m, idx) => normalizeMemberFromBackend(m, idx)));
    setErrors({
      group: null,
      restaurants: null,
      menu: null,
      combos: null,
      recommendations: null,
      action: null,
    });
    setDietaryWarning(null);
    setAllergenWarning(null);
    setSuccessNotice(null);
    setWorkflow({
      workflowGroupId: null,
      mealType: 'Lunch',
      selectedMainDishes: {},
      selectedCompleteCombo: null,
      selectedVegCombo: null,
      selectedNonVegCombo: null,
      memberPlatters: [],
      sharedExtras: [],
      originalComboTotal: 0,
      customVegItems: [],
      customNonVegItems: [],
      extraItems: [],
      previousTotal: null,
    });
    try {
      localStorage.removeItem(WORKFLOW_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  /**
   * Stage 2.8: Start a non-destructive interactive hackathon demo.
   * Preserves any existing saved user group session in BACKUP_SESSION_KEY,
   * seeds sample restaurants if DB is empty, creates an isolated Demo Squad,
   * generates 3 smart combo recommendations, and pre-applies Balanced so judges
   * can explore both Smart Combos and live Dish Replacement immediately.
   */
  const startInteractiveDemo = async () => {
    setLoading((prev) => ({ ...prev, saving: true, recommendations: true }));
    setErrors((prev) => ({ ...prev, action: null, recommendations: null }));
    setDietaryWarning(null);
    setAllergenWarning(null);
    setSuccessNotice(null);

    try {
      // Preserve existing non-demo group session before entering demo mode
      if (groupId && !isDemoMode) {
        try {
          localStorage.setItem(
            BACKUP_SESSION_KEY,
            JSON.stringify({ groupId, groupCode })
          );
          setHasSavedUserBackup(true);
        } catch {
          // Ignore storage issues
        }
      }

      // 1. Ensure sample restaurants & menus exist in MongoDB
      let activeRestaurants = restaurants;
      if (!activeRestaurants || activeRestaurants.length === 0) {
        await restaurantService.seedDemoRestaurants();
        const fetched = await fetchRestaurants();
        activeRestaurants = fetched.data || [];
        await fetchCombos();
      }

      const demoRestaurant =
        activeRestaurants.find((r) =>
          r.restaurantName.toLowerCase().includes('spiceyard')
        ) || activeRestaurants[0];

      if (!demoRestaurant) {
        throw new Error('Unable to load sample restaurant data from backend.');
      }

      // 2. Create a clearly labelled isolated Demo Squad in MongoDB
      const demoMembersPayload = [
        {
          name: 'Ananya',
          dietaryPreference: 'Veg',
          preferredFoodCategories: ['Biryani & Rice', 'North Indian Bowls'],
          individualBudget: 195,
          spicePreference: 'Medium',
          allergies: ['Peanuts'],
          excludedIngredients: ['Mushroom'],
        },
        {
          name: 'Rohan',
          dietaryPreference: 'Veg',
          preferredFoodCategories: ['North Indian Bowls', 'Momos & Asian'],
          individualBudget: 200,
          spicePreference: 'Mild',
          allergies: [],
          excludedIngredients: [],
        },
        {
          name: 'Kabir',
          dietaryPreference: 'Non-Veg',
          preferredFoodCategories: ['Biryani & Rice', 'Wraps & Rolls'],
          individualBudget: 250,
          spicePreference: 'Spicy',
          allergies: [],
          excludedIngredients: [],
        },
        {
          name: 'Vikram',
          dietaryPreference: 'Non-Veg',
          preferredFoodCategories: ['North Indian Bowls'],
          individualBudget: 220,
          spicePreference: 'Mild',
          allergies: [],
          excludedIngredients: [],
        },
        {
          name: 'Meera',
          dietaryPreference: 'Non-Veg',
          preferredFoodCategories: ['Wraps & Rolls', 'Momos & Asian'],
          individualBudget: 200,
          spicePreference: 'Spicy',
          allergies: [],
          excludedIngredients: [],
        },
        {
          name: 'Arjun',
          dietaryPreference: 'Flexible',
          preferredFoodCategories: ['Momos & Asian', 'Biryani & Rice'],
          individualBudget: 200,
          spicePreference: 'Medium',
          allergies: [],
          excludedIngredients: [],
        },
      ];

      const groupRes = await groupService.createGroup({
        groupName: 'Demo Squad: Hostel Block-B (Sample)',
        createdBy: 'Ananya (Demo)',
        totalMembers: 6,
        totalBudget: 1200,
        members: demoMembersPayload,
        status: 'Preferences Ready',
      });

      const createdDemoGroup = groupRes.data;
      applyBackendGroup(createdDemoGroup);

      try {
        localStorage.setItem(DEMO_MODE_KEY, 'true');
      } catch {
        // Ignore storage errors
      }
      setIsDemoMode(true);

      // 3. Select restaurant, fetch menu, and generate 3 Smart Recommendations
      setSelectedRestaurantId(demoRestaurant._id);
      await fetchRestaurantMenu(demoRestaurant._id);

      const recRes = await recommendationService.generateRecommendations({
        groupId: createdDemoGroup._id,
        restaurantId: demoRestaurant._id,
      });

      const recData = recRes.data || {};
      const recList = recData.recommendations || [];
      setRecommendations(recList);
      setRecommendationDiagnostics(recData.diagnostics || null);
      setRecommendationRestaurant(recData.restaurant || null);

      // 4. Pre-apply Balanced combo so Customize page is immediately populated too
      const preferredRec =
        recList.find((r) => r.type === 'Balanced') || recList[0];
      if (preferredRec) {
        const applied = await recommendationService.customizeRecommendation({
          groupId: createdDemoGroup._id,
          restaurantId: demoRestaurant._id,
          assignments: preferredRec.memberAssignments.map((a) => ({
            memberId: a.memberId,
            menuItemId: a.menuItemId,
          })),
        });
        applyBackendGroup(applied.data);
      }

      setSuccessNotice(
        `Interactive Demo ready (${createdDemoGroup.groupCode})! Compare 3 Smart Combos or click Customize to test dish swaps.`
      );
      return { ok: true, groupCode: createdDemoGroup.groupCode };
    } catch (err) {
      setErrors((prev) => ({ ...prev, action: err.message }));
      return { ok: false, message: err.message };
    } finally {
      setLoading((prev) => ({ ...prev, saving: false, recommendations: false }));
    }
  };

  /**
   * Exit Demo Mode and restore the user's previous saved group if one existed.
   */
  const exitInteractiveDemo = async () => {
    let backup = null;
    try {
      const raw = localStorage.getItem(BACKUP_SESSION_KEY);
      backup = raw ? JSON.parse(raw) : null;
      localStorage.removeItem(BACKUP_SESSION_KEY);
      localStorage.removeItem(DEMO_MODE_KEY);
    } catch {
      backup = null;
    }

    setIsDemoMode(false);
    setHasSavedUserBackup(false);
    setRecommendations([]);
    setRecommendationDiagnostics(null);
    setDietaryWarning(null);
    setAllergenWarning(null);

    if (backup?.groupId) {
      const restored = await fetchGroupById(backup.groupId);
      if (restored.ok) {
        setSuccessNotice(
          `Restored your previous saved group (${backup.groupCode}).`
        );
        return;
      }
    }

    clearGroupSession();
  };

  // Authoritative live pricing derived from backend-saved member assignments
  const liveTotals = useMemo(() => {
    const memberEntries = members.map((member) => {
      const dish = member.assignedDish?.itemName ? member.assignedDish : null;
      const price = dish ? Number(dish.unitPrice || 0) : 0;
      const diffFromMemberBudget = price - (member.budget || 0);
      return {
        member,
        dish,
        price,
        diffFromMemberBudget,
        isOverMemberBudget: price > (member.budget || 0),
      };
    });

    const computedFromAssignments = memberEntries.reduce(
      (sum, e) => sum + e.price,
      0
    );
    const totalPrice =
      computedFromAssignments > 0
        ? Math.round(computedFromAssignments * 100) / 100
        : Math.round(Number(estimatedTotal || 0) * 100) / 100;

    const perPersonAvg =
      members.length > 0
        ? Math.round((totalPrice / members.length) * 100) / 100
        : 0;
    const budgetDiff = Math.round((totalPrice - groupConfig.totalBudget) * 100) / 100;
    const isOverBudget = totalPrice > groupConfig.totalBudget;

    return {
      memberEntries,
      totalPrice,
      perPersonAvg,
      budgetDiff,
      isOverBudget,
    };
  }, [members, estimatedTotal, groupConfig.totalBudget]);

  const setMealType = useCallback((mealType) => {
    const safeMeal = normalizeMealType(mealType);
    setWorkflow((prev) => ({
      ...prev,
      mealType: safeMeal,
    }));
    setGroupConfig((cfg) => ({
      ...cfg,
      mealTime: safeMeal,
    }));
  }, []);

  const toggleMemberMainDish = useCallback((memberId, menuItemId) => {
    const idStr = String(menuItemId);
    setWorkflow((prev) => {
      const current = Array.isArray(prev.selectedMainDishes?.[memberId])
        ? prev.selectedMainDishes[memberId]
        : [];
      const exists = current.includes(idStr);
      const next = exists
        ? current.filter((x) => x !== idStr)
        : [...current, idStr];
      return {
        ...prev,
        selectedMainDishes: {
          ...prev.selectedMainDishes,
          [memberId]: next,
        },
      };
    });
  }, []);

  const isOrderLocked =
    orderStatus === 'CONFIRMED' ||
    editStatus === 'LOCKED' ||
    groupConfig.status === 'CONFIRMED';

  const selectCompleteGroupCombo = useCallback((combo) => {
    if (!combo || isOrderLocked) return null;

    const clonedPlatters = (combo.memberPlatters || []).map((p) => {
      const mainItems = (p.mainItems || []).map((i) => ({
        ...i,
        imageUrl: resolveDishImage(i),
      }));
      const sideItems = (p.sideItems || []).map((i) => ({
        ...i,
        imageUrl: resolveDishImage(i),
      }));
      const extraItems = (p.extraItems || []).map((i) => ({
        ...i,
        imageUrl: resolveDishImage(i),
      }));
      const platterTotal =
        Math.round(
          [...mainItems, ...sideItems, ...extraItems].reduce(
            (sum, i) => sum + Number(i.unitPrice) * Number(i.quantity),
            0
          ) * 100
        ) / 100;
      const isNonVeg = p.dietaryPreference === 'Non-Veg' || p.dietary === 'non-veg';
      return {
        ...p,
        dietaryPreference: isNonVeg ? 'Non-Veg' : 'Veg',
        dietary: isNonVeg ? 'non-veg' : 'veg',
        mainItems,
        sideItems,
        extraItems,
        platterTotal,
      };
    });

    const vegComboMeta = combo.vegSection
      ? {
          id: `${combo.id}-veg`,
          categoryTag: combo.categoryTag,
          comboName: `${combo.comboName} (Veg Section)`,
          restaurantId: String(combo.restaurantId),
          restaurantName: combo.restaurantName,
          totalPrice: combo.vegSubtotal,
          memberCount: combo.vegCount,
          reason: combo.reason,
        }
      : null;

    const nonVegComboMeta = combo.nonVegSection
      ? {
          id: `${combo.id}-nonveg`,
          categoryTag: combo.categoryTag,
          comboName: `${combo.comboName} (Non-Veg Section)`,
          restaurantId: String(combo.restaurantId),
          restaurantName: combo.restaurantName,
          totalPrice: combo.nonVegSubtotal,
          memberCount: combo.nonVegCount,
          reason: combo.reason,
        }
      : null;

    const nextWorkflow = {
      mealType: combo.mealType || 'Lunch',
      selectedCompleteCombo: {
        id: combo.id,
        categoryTag: combo.categoryTag,
        comboName: combo.comboName,
        description: combo.description || '',
        reason: combo.reason || '',
        restaurantId: String(combo.restaurantId),
        restaurantName: combo.restaurantName,
        restaurantLocation: combo.restaurantLocation || '',
        mealType: combo.mealType,
        totalMembers: combo.totalMembers,
        vegCount: combo.vegCount,
        nonVegCount: combo.nonVegCount,
        vegSubtotal: combo.vegSubtotal,
        nonVegSubtotal: combo.nonVegSubtotal,
        totalPrice: combo.totalPrice,
        pricePerPerson: combo.pricePerPerson,
        vegSection: combo.vegSection || null,
        nonVegSection: combo.nonVegSection || null,
      },
      selectedVegCombo: vegComboMeta,
      selectedNonVegCombo: nonVegComboMeta,
      memberPlatters: clonedPlatters,
      sharedExtras: [],
      originalComboTotal: Number(combo.totalPrice || 0),
      customVegItems: combo.vegSection?.items || [],
      customNonVegItems: combo.nonVegSection?.items || [],
      extraItems: [],
      previousTotal: null,
    };

    setSelectedRestaurantId(String(combo.restaurantId));
    setWorkflow((prev) => ({
      ...prev,
      ...nextWorkflow,
    }));

    return nextWorkflow;
  }, [isOrderLocked]);

  const selectWorkflowCombo = useCallback((groupKind, combo) => {
    setWorkflow((prev) => {
      const prevTotal =
        (prev.memberPlatters || []).reduce((s, p) => s + Number(p.platterTotal || 0), 0) +
        (prev.sharedExtras || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0);

      const isVegKind = groupKind === 'Veg';
      const nextVegCombo = isVegKind ? combo : prev.selectedVegCombo;
      const nextNonVegCombo = isVegKind ? prev.selectedNonVegCombo : combo;

      // Keep the other dietary group's platters if from the SAME restaurant; otherwise replace cleanly
      const sameRestaurant =
        (isVegKind
          ? prev.selectedNonVegCombo?.restaurantId
          : prev.selectedVegCombo?.restaurantId) === combo?.restaurantId;

      const keptPlatters = sameRestaurant
        ? (prev.memberPlatters || []).filter((p) => {
            const pIsNonVeg = p.dietaryPreference === 'Non-Veg' || p.dietary === 'non-veg';
            return isVegKind ? pIsNonVeg : !pIsNonVeg;
          })
        : [];

      const incomingPlatters = (combo?.memberPlatters || []).map((p) => ({
        ...p,
        mainItems: (p.mainItems || []).map((i) => ({ ...i })),
        sideItems: (p.sideItems || []).map((i) => ({ ...i })),
        extraItems: (p.extraItems || []).map((i) => ({ ...i })),
        platterTotal: Math.round(
          [...(p.mainItems || []), ...(p.sideItems || [])].reduce(
            (sum, i) => sum + Number(i.unitPrice) * Number(i.quantity),
            0
          ) * 100
        ) / 100,
      }));

      // Keep members in a predictable deterministic order
      const mergedPlatters = [...keptPlatters, ...incomingPlatters];
      const nextOriginalTotal = Math.round(
        (Number((sameRestaurant ? nextVegCombo?.totalPrice : isVegKind ? combo?.totalPrice : 0) || 0) +
          Number((sameRestaurant ? nextNonVegCombo?.totalPrice : !isVegKind ? combo?.totalPrice : 0) || 0)) *
          100
      ) / 100;

      const clonedItems = (combo?.items || []).map((item) => ({
        ...item,
        originalItemName: item.itemName,
        originalUnitPrice: item.unitPrice,
        priceDiff: 0,
      }));

      return {
        ...prev,
        selectedVegCombo: sameRestaurant ? nextVegCombo : isVegKind ? combo : null,
        selectedNonVegCombo: sameRestaurant ? nextNonVegCombo : !isVegKind ? combo : null,
        memberPlatters: mergedPlatters,
        sharedExtras: sameRestaurant ? prev.sharedExtras || [] : [],
        originalComboTotal: nextOriginalTotal,
        customVegItems: isVegKind ? clonedItems : sameRestaurant ? prev.customVegItems : [],
        customNonVegItems: !isVegKind ? clonedItems : sameRestaurant ? prev.customNonVegItems : [],
        extraItems: sameRestaurant ? prev.extraItems || [] : [],
        previousTotal: prevTotal > 0 ? prevTotal : null,
      };
    });
  }, []);

  const recomputePlatterTotal = (platter) => {
    const sum = [
      ...(platter.mainItems || []),
      ...(platter.sideItems || []),
      ...(platter.extraItems || []),
    ].reduce((acc, i) => acc + Number(i.unitPrice) * Number(i.quantity), 0);
    return Math.round(sum * 100) / 100;
  };

  const updatePlatterItemQty = useCallback((memberId, section, menuItemId, role, delta) => {
    if (isOrderLocked) return;
    setWorkflow((prev) => {
      const nextPlatters = (prev.memberPlatters || []).map((platter) => {
        if (String(platter.memberId) !== String(memberId)) return platter;
        const list = (platter[section] || [])
          .map((item) => {
            if (String(item.menuItemId) === String(menuItemId) && item.role === role) {
              const nextQty = Math.max(0, Number(item.quantity || 0) + delta);
              if (nextQty === 0) return null;
              return {
                ...item,
                quantity: nextQty,
                subtotal: Math.round(nextQty * Number(item.unitPrice) * 100) / 100,
              };
            }
            return item;
          })
          .filter(Boolean);
        const updated = { ...platter, [section]: list };
        updated.platterTotal = recomputePlatterTotal(updated);
        return updated;
      });
      return { ...prev, memberPlatters: nextPlatters };
    });
  }, [isOrderLocked]);

  const removePlatterItem = useCallback((memberId, section, menuItemId, role) => {
    if (isOrderLocked) return;
    setWorkflow((prev) => {
      const nextPlatters = (prev.memberPlatters || []).map((platter) => {
        if (String(platter.memberId) !== String(memberId)) return platter;
        const list = (platter[section] || []).filter(
          (item) => !(String(item.menuItemId) === String(menuItemId) && item.role === role)
        );
        const updated = { ...platter, [section]: list };
        updated.platterTotal = recomputePlatterTotal(updated);
        return updated;
      });
      return { ...prev, memberPlatters: nextPlatters };
    });
  }, [isOrderLocked]);

  const replacePlatterItem = useCallback((memberId, section, oldMenuItemId, oldRole, newDish, allergenWarning = '') => {
    if (!newDish || isOrderLocked) return;
    setWorkflow((prev) => {
      const nextPlatters = (prev.memberPlatters || []).map((platter) => {
        if (String(platter.memberId) !== String(memberId)) return platter;
        // Strict two-way dietary guard: never allow moving/replacing across Veg and Non-Veg categories
        if (!checkStrictDietaryMatch(newDish, platter.dietaryPreference).allowed) {
          return platter;
        }
        const list = (platter[section] || []).map((item) => {
          if (String(item.menuItemId) === String(oldMenuItemId) && item.role === oldRole) {
            const newPrice = Number(newDish.price);
            const origPrice = Number(item.originalUnitPrice ?? item.unitPrice);
            return {
              ...item,
              menuItemId: String(newDish._id),
              itemName: newDish.itemName,
              dietaryType: newDish.dietaryType,
              category: newDish.category || '',
              imageUrl: resolveDishImage(newDish),
              unitPrice: newPrice,
              subtotal: Math.round(Number(item.quantity) * newPrice * 100) / 100,
              allergens: Array.isArray(newDish.allergens) ? newDish.allergens : [],
              ingredients: Array.isArray(newDish.ingredients) ? newDish.ingredients : [],
              spiceLevel: newDish.spiceLevel || '',
              allergenWarning,
              priceDiff: Math.round((newPrice - origPrice) * 100) / 100,
              isReplaced: true,
              replacedAt: Date.now(),
            };
          }
          return item;
        });
        const updated = { ...platter, [section]: list };
        updated.platterTotal = recomputePlatterTotal(updated);
        return updated;
      });
      return { ...prev, memberPlatters: nextPlatters };
    });
  }, [isOrderLocked]);

  const addItemToPlatter = useCallback((targetMemberId, dish, role = 'Extra', allergenWarning = '') => {
    if (!dish || dish.available !== true || isOrderLocked) return;
    const newEntry = {
      menuItemId: String(dish._id),
      itemName: dish.itemName,
      dietaryType: dish.dietaryType,
      category: dish.category || '',
      imageUrl: resolveDishImage(dish),
      unitPrice: Number(dish.price),
      quantity: 1,
      subtotal: Number(dish.price),
      role,
      allergens: Array.isArray(dish.allergens) ? dish.allergens : [],
      ingredients: Array.isArray(dish.ingredients) ? dish.ingredients : [],
      spiceLevel: dish.spiceLevel || '',
      allergenWarning,
      originalMenuItemId: String(dish._id),
      originalItemName: dish.itemName,
      originalUnitPrice: Number(dish.price),
      priceDiff: 0,
      isReplaced: false,
      isAdded: true,
      addedAt: Date.now(),
    };

    setWorkflow((prev) => {
      // Common/shared sides are strictly prohibited — items must be added to a matching Veg or Non-Veg platter
      if (!targetMemberId || targetMemberId === 'shared') {
        return prev;
      }

      const section = role === 'Side Dish' ? 'sideItems' : role === 'Main Dish' ? 'mainItems' : 'extraItems';
      const nextPlatters = (prev.memberPlatters || []).map((platter) => {
        if (String(platter.memberId) !== String(targetMemberId)) return platter;
        // Strict two-way dietary guard
        if (!checkStrictDietaryMatch(dish, platter.dietaryPreference).allowed) {
          return platter;
        }
        const current = platter[section] || [];
        const existing = current.find((i) => String(i.menuItemId) === String(dish._id));
        const nextList = existing
          ? current.map((i) =>
              String(i.menuItemId) === String(dish._id)
                ? {
                    ...i,
                    quantity: i.quantity + 1,
                    subtotal: Math.round((i.quantity + 1) * Number(i.unitPrice) * 100) / 100,
                    addedAt: Date.now(),
                  }
                : i
            )
          : [...current, newEntry];
        const updated = { ...platter, [section]: nextList };
        updated.platterTotal = recomputePlatterTotal(updated);
        return updated;
      });
      return { ...prev, memberPlatters: nextPlatters };
    });
  }, [isOrderLocked]);

  const updateSharedExtraQty = useCallback((menuItemId, delta) => {
    if (isOrderLocked) return;
    setWorkflow((prev) => {
      const next = (prev.sharedExtras || [])
        .map((item) => {
          if (String(item.menuItemId) !== String(menuItemId)) return item;
          const nextQty = Math.max(0, Number(item.quantity || 0) + delta);
          if (nextQty === 0) return null;
          return {
            ...item,
            quantity: nextQty,
            subtotal: Math.round(nextQty * Number(item.unitPrice) * 100) / 100,
          };
        })
        .filter(Boolean);
      return { ...prev, sharedExtras: next };
    });
  }, [isOrderLocked]);

  const removeSharedExtra = useCallback((menuItemId) => {
    if (isOrderLocked) return;
    setWorkflow((prev) => ({
      ...prev,
      sharedExtras: (prev.sharedExtras || []).filter(
        (item) => String(item.menuItemId) !== String(menuItemId)
      ),
    }));
  }, [isOrderLocked]);

  const persistPlatterToBackend = useCallback(
    async (overrideWorkflow = null) => {
      if (!groupId) {
        return { ok: false, skipped: true, message: 'No active saved group.' };
      }
      if (isOrderLocked) {
        return {
          ok: false,
          orderLocked: true,
          message: 'Order is already confirmed and cannot be modified.',
        };
      }
      const wf = overrideWorkflow || workflow;
      const restId =
        wf.selectedCompleteCombo?.restaurantId ||
        wf.selectedVegCombo?.restaurantId ||
        wf.selectedNonVegCombo?.restaurantId ||
        selectedRestaurantId;
      if (!restId || !Array.isArray(wf.memberPlatters) || wf.memberPlatters.length === 0) {
        return { ok: false, skipped: true, message: 'No platter selected yet.' };
      }

      const serializeItem = (item) => ({
        menuItemId: item.menuItemId,
        role: item.role,
        quantity: item.quantity,
        originalMenuItemId: item.originalMenuItemId || null,
        isAdded: Boolean(item.isAdded),
      });

      const payload = {
        restaurantId: restId,
        mealType: normalizeMealType(wf.mealType || groupConfig.mealTime),
        selectedCompleteCombo: wf.selectedCompleteCombo
          ? {
              id: wf.selectedCompleteCombo.id,
              categoryTag: wf.selectedCompleteCombo.categoryTag,
              comboName: wf.selectedCompleteCombo.comboName,
              description: wf.selectedCompleteCombo.description || '',
              reason: wf.selectedCompleteCombo.reason || '',
              totalMembers: wf.selectedCompleteCombo.totalMembers,
              vegCount: wf.selectedCompleteCombo.vegCount,
              nonVegCount: wf.selectedCompleteCombo.nonVegCount,
            }
          : null,
        selectedVegCombo: wf.selectedVegCombo
          ? {
              id: wf.selectedVegCombo.id,
              categoryTag: wf.selectedVegCombo.categoryTag,
              comboName: wf.selectedVegCombo.comboName,
              memberCount: wf.selectedVegCombo.memberCount,
              reason: wf.selectedVegCombo.reason,
            }
          : null,
        selectedNonVegCombo: wf.selectedNonVegCombo
          ? {
              id: wf.selectedNonVegCombo.id,
              categoryTag: wf.selectedNonVegCombo.categoryTag,
              comboName: wf.selectedNonVegCombo.comboName,
              memberCount: wf.selectedNonVegCombo.memberCount,
              reason: wf.selectedNonVegCombo.reason,
            }
          : null,
        memberPlatters: wf.memberPlatters.map((p) => ({
          memberId: p.memberId,
          memberName: p.memberName,
          mainItems: (p.mainItems || []).map(serializeItem),
          sideItems: (p.sideItems || []).map(serializeItem),
          extraItems: (p.extraItems || []).map(serializeItem),
        })),
        sharedExtras: (wf.sharedExtras || []).map(serializeItem),
      };

      try {
        const res = await groupService.savePlatterCustomization(groupId, payload);
        if (res.data?.estimatedTotal !== undefined) {
          setEstimatedTotal(res.data.estimatedTotal);
        }
        return {
          ok: true,
          data: res.data,
          pricing: res.pricing || null,
          allergenWarnings: res.allergenWarnings || [],
        };
      } catch (err) {
        return { ok: false, message: err.message };
      }
    },
    [groupId, isOrderLocked, workflow, selectedRestaurantId, groupConfig.mealTime]
  );

  /**
   * Authoritatively confirm and permanently lock the group order on MongoDB.
   * Uses a ref mutex to prevent duplicate simultaneous submissions.
   * Never locks local state until backend confirmation succeeds.
   */
  const confirmOrderOnBackend = useCallback(
    async (overrideWorkflow = null) => {
      if (confirmInFlightRef.current) {
        return {
          ok: false,
          duplicate: true,
          message: 'Order confirmation is already in progress.',
        };
      }
      if (isOrderLocked) {
        return {
          ok: false,
          orderLocked: true,
          message: 'Order is already confirmed and cannot be modified.',
        };
      }
      if (!groupId) {
        return {
          ok: false,
          message: 'No active saved group found. Please complete Group Setup first so your order can be saved.',
        };
      }

      const wf = overrideWorkflow || workflow;
      const restId =
        wf.selectedCompleteCombo?.restaurantId ||
        wf.selectedVegCombo?.restaurantId ||
        wf.selectedNonVegCombo?.restaurantId ||
        selectedRestaurantId;

      if (!restId || !Array.isArray(wf.memberPlatters) || wf.memberPlatters.length === 0) {
        return {
          ok: false,
          message: 'Please select a complete group combo before confirming.',
        };
      }

      confirmInFlightRef.current = true;
      setConfirmingOrder(true);
      setErrors((prev) => ({ ...prev, action: null }));

      const serializeItem = (item) => ({
        menuItemId: item.menuItemId,
        role: item.role,
        quantity: item.quantity,
        originalMenuItemId: item.originalMenuItemId || null,
        isAdded: Boolean(item.isAdded),
      });

      const payload = {
        restaurantId: restId,
        mealType: normalizeMealType(wf.mealType || groupConfig.mealTime),
        selectedCompleteCombo: wf.selectedCompleteCombo
          ? {
              id: wf.selectedCompleteCombo.id,
              comboName: wf.selectedCompleteCombo.comboName,
              categoryTag: wf.selectedCompleteCombo.categoryTag,
            }
          : null,
        memberPlatters: wf.memberPlatters.map((p) => ({
          memberId: p.memberId,
          memberName: p.memberName,
          mainItems: (p.mainItems || []).map(serializeItem),
          sideItems: (p.sideItems || []).map(serializeItem),
          extraItems: (p.extraItems || []).map(serializeItem),
        })),
        sharedExtras: (wf.sharedExtras || []).map(serializeItem),
      };

      try {
        const res = await groupService.confirmOrder(groupId, payload);
        if (res.data) {
          applyBackendGroup(res.data);
        } else {
          setOrderStatus('CONFIRMED');
          setEditStatus('LOCKED');
          if (res.confirmedOrder) setConfirmedOrder(res.confirmedOrder);
        }
        setSuccessNotice('Your group order has been successfully confirmed in ComboCrew.');
        return {
          ok: true,
          data: res.data,
          confirmedOrder: res.confirmedOrder || res.data?.confirmedOrder || null,
          orderId: res.orderId || res.confirmedOrder?.orderId || null,
        };
      } catch (err) {
        // If backend reports order is already confirmed/locked, sync locked state honestly
        if (err.status === 409 || err.data?.orderLocked) {
          await fetchGroupById(groupId);
          return {
            ok: false,
            orderLocked: true,
            message: err.message || 'Order is already confirmed and cannot be modified.',
          };
        }
        setErrors((prev) => ({ ...prev, action: err.message }));
        return {
          ok: false,
          message:
            err.message ||
            'Could not confirm your order right now. Your order remains editable—please try again.',
        };
      } finally {
        confirmInFlightRef.current = false;
        setConfirmingOrder(false);
      }
    },
    [
      groupId,
      isOrderLocked,
      workflow,
      selectedRestaurantId,
      groupConfig.mealTime,
      applyBackendGroup,
      fetchGroupById,
    ]
  );

  const updateWorkflowItemQty = useCallback((groupKey, menuItemId, role, delta) => {
    setWorkflow((prev) => {
      const prevTotal =
        (prev.customVegItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0) +
        (prev.customNonVegItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0) +
        (prev.extraItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0);

      const field =
        groupKey === 'veg'
          ? 'customVegItems'
          : groupKey === 'non-veg'
          ? 'customNonVegItems'
          : 'extraItems';

      const nextList = (prev[field] || [])
        .map((item) => {
          if (String(item.menuItemId) === String(menuItemId) && item.role === role) {
            const nextQty = Math.max(0, Number(item.quantity || 0) + delta);
            if (nextQty === 0) return null;
            return {
              ...item,
              quantity: nextQty,
              subtotal: Math.round(nextQty * item.unitPrice * 100) / 100,
            };
          }
          return item;
        })
        .filter(Boolean);

      return {
        ...prev,
        [field]: nextList,
        previousTotal: prevTotal,
      };
    });
  }, []);

  const removeWorkflowItem = useCallback((groupKey, menuItemId, role) => {
    setWorkflow((prev) => {
      const prevTotal =
        (prev.customVegItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0) +
        (prev.customNonVegItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0) +
        (prev.extraItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0);

      const field =
        groupKey === 'veg'
          ? 'customVegItems'
          : groupKey === 'non-veg'
          ? 'customNonVegItems'
          : 'extraItems';

      return {
        ...prev,
        [field]: (prev[field] || []).filter(
          (item) => !(String(item.menuItemId) === String(menuItemId) && item.role === role)
        ),
        previousTotal: prevTotal,
      };
    });
  }, []);

  const addExtraWorkflowItem = useCallback((dish, imageUrl = '') => {
    if (!dish || dish.available !== true) return;
    setWorkflow((prev) => {
      const prevTotal =
        (prev.customVegItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0) +
        (prev.customNonVegItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0) +
        (prev.extraItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0);

      const existing = (prev.extraItems || []).find(
        (i) => String(i.menuItemId) === String(dish._id)
      );
      let nextExtras;
      if (existing) {
        nextExtras = prev.extraItems.map((i) =>
          String(i.menuItemId) === String(dish._id)
            ? {
                ...i,
                quantity: i.quantity + 1,
                subtotal: Math.round((i.quantity + 1) * i.unitPrice * 100) / 100,
              }
            : i
        );
      } else {
        nextExtras = [
          ...(prev.extraItems || []),
          {
            menuItemId: String(dish._id),
            itemName: dish.itemName,
            dietaryType: dish.dietaryType,
            category: dish.category || '',
            imageUrl: imageUrl || resolveDishImage(dish),
            unitPrice: Number(dish.price),
            quantity: 1,
            subtotal: Number(dish.price),
            role: 'Extra',
            allergens: Array.isArray(dish.allergens) ? dish.allergens : [],
            ingredients: Array.isArray(dish.ingredients) ? dish.ingredients : [],
            spiceLevel: dish.spiceLevel || '',
            originalItemName: dish.itemName,
            originalUnitPrice: Number(dish.price),
            priceDiff: 0,
          },
        ];
      }

      return {
        ...prev,
        extraItems: nextExtras,
        previousTotal: prevTotal,
      };
    });
  }, []);

  const replaceWorkflowItem = useCallback((groupKey, oldItemId, oldRole, newDish, imageUrl = '') => {
    setWorkflow((prev) => {
      const prevTotal =
        (prev.customVegItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0) +
        (prev.customNonVegItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0) +
        (prev.extraItems || []).reduce((s, i) => s + i.unitPrice * i.quantity, 0);

      const field = groupKey === 'veg' ? 'customVegItems' : 'customNonVegItems';
      const nextList = (prev[field] || []).map((item) => {
        if (String(item.menuItemId) === String(oldItemId) && item.role === oldRole) {
          const newPrice = Number(newDish.price);
          const origPrice = Number(item.originalUnitPrice ?? item.unitPrice);
          return {
            ...item,
            menuItemId: String(newDish._id),
            itemName: newDish.itemName,
            dietaryType: newDish.dietaryType,
            category: newDish.category || '',
            imageUrl: imageUrl || newDish.imageUrl || item.imageUrl,
            unitPrice: newPrice,
            subtotal: Math.round(item.quantity * newPrice * 100) / 100,
            allergens: Array.isArray(newDish.allergens) ? newDish.allergens : [],
            ingredients: Array.isArray(newDish.ingredients) ? newDish.ingredients : [],
            spiceLevel: newDish.spiceLevel || '',
            priceDiff: Math.round((newPrice - origPrice) * 100) / 100,
          };
        }
        return item;
      });

      return {
        ...prev,
        [field]: nextList,
        previousTotal: prevTotal,
      };
    });
  }, []);

  const resetWorkflowSelections = useCallback(() => {
    setWorkflow((prev) => ({
      ...prev,
      mealType: prev.mealType || 'Lunch',
      selectedCompleteCombo: null,
      selectedVegCombo: null,
      selectedNonVegCombo: null,
      memberPlatters: [],
      sharedExtras: [],
      originalComboTotal: 0,
      customVegItems: [],
      customNonVegItems: [],
      extraItems: [],
      previousTotal: null,
    }));
  }, []);

  const value = {
    // Session & Backend State
    groupId,
    groupCode,
    isDemoMode,
    hasSavedUserBackup,
    groupConfig,
    members,
    restaurants,
    selectedRestaurantId,
    selectedRestaurant,
    restaurantMenu,
    combos,
    selectedComboId,
    selectedCombo,
    recommendations,
    recommendationDiagnostics,
    recommendationRestaurant,
    swiggyMcp,
    estimatedTotal,
    liveTotals,
    workflow,
    orderStatus,
    editStatus,
    confirmedOrder,
    isOrderLocked,
    confirmingOrder,
    backendStatus,
    loading,
    errors,
    dietaryWarning,
    allergenWarning,
    successNotice,
    setDietaryWarning,
    setAllergenWarning,
    setSuccessNotice,
    setErrors,

    // Actions
    refreshBackendHealth,
    refreshSwiggyMcpStatus,
    fetchGroupById,
    fetchRestaurants,
    fetchCombos,
    fetchRestaurantMenu,
    createGroupOnBackend,
    updateMemberLocal,
    savePreferencesToBackend,
    addMemberOnBackend,
    removeMemberOnBackend,
    seedDemoRestaurantsAndCombos,
    selectRestaurant,
    generateSmartRecommendations,
    applyRecommendationToGroup,
    selectComboForGroup,
    replaceMemberDish,
    clearGroupSession,
    startInteractiveDemo,
    exitInteractiveDemo,
    setMealType,
    toggleMemberMainDish,
    selectCompleteGroupCombo,
    selectWorkflowCombo,
    updatePlatterItemQty,
    removePlatterItem,
    replacePlatterItem,
    addItemToPlatter,
    updateSharedExtraQty,
    removeSharedExtra,
    persistPlatterToBackend,
    confirmOrderOnBackend,
    updateWorkflowItemQty,
    removeWorkflowItem,
    addExtraWorkflowItem,
    replaceWorkflowItem,
    resetWorkflowSelections,
  };

  return (
    <ComboContext.Provider value={value}>{children}</ComboContext.Provider>
  );
}

export function useCombo() {
  const ctx = useContext(ComboContext);
  if (!ctx) {
    throw new Error('useCombo must be used inside a ComboProvider');
  }
  return ctx;
}
