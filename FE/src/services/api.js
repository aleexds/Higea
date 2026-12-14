import { isPatientAppRuntime } from '../utils/appPlatform';

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
const TOKEN_STORAGE_KEY = 'higea_auth_token';
let inMemoryWebToken = null;

export function getStoredToken() {
  if (!isPatientAppRuntime()) {
    return inMemoryWebToken;
  }
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return inMemoryWebToken;
  }
}

export function setStoredToken(token) {
  inMemoryWebToken = token || null;
  if (!isPatientAppRuntime()) {
    try {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // ignore
    }
    return;
  }
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignorar errores de almacenamiento en modo privado restringido
  }
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', errors = [] } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

/**
 * Cliente HTTP centralizado de Higea.
 * Adjunta el JWT activo, normaliza respuestas JSON y propaga errores claros.
 */
export async function apiRequest(path, { method = 'GET', body, token, headers = {}, skipAuthRedirect = false } = {}) {
  const authToken = token !== undefined ? token : getStoredToken();
  const reqHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined && !(body instanceof FormData)) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  if (authToken) {
    reqHeaders.Authorization = `Bearer ${authToken}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
      method,
      headers: reqHeaders,
      credentials: 'include',
      body: body !== undefined ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
    });
  } catch {
    throw new ApiError(
      'No se pudo conectar con el servidor de Higea. Verifica que el servicio esté activo e intenta nuevamente.',
      { status: 0, code: 'NETWORK_ERROR' }
    );
  }

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && !skipAuthRedirect && typeof unauthorizedHandler === 'function') {
      unauthorizedHandler();
    }
    const fallbackMessage =
      response.status === 502 || response.status === 503 || response.status === 504
        ? 'No se pudo conectar con el servidor de Higea (puerto 3001). Asegúrate de que el backend esté iniciado.'
        : `Error del servidor (${response.status}).`;

    throw new ApiError(
      payload?.message || fallbackMessage,
      {
        status: response.status,
        code: payload?.code || 'REQUEST_FAILED',
        errors: Array.isArray(payload?.errors) ? payload.errors : [],
      }
    );
  }

  return payload;
}

export const authApi = {
  getCaptcha: () => apiRequest('/auth/captcha', { method: 'GET', skipAuthRedirect: true }),
  login: (credentials) =>
    apiRequest('/auth/login', {
      method: 'POST',
      body: credentials,
      skipAuthRedirect: true,
    }),

  register: (payload) =>
    apiRequest('/auth/register', {
      method: 'POST',
      body: payload,
      skipAuthRedirect: true,
    }),

  me: () => apiRequest('/auth/me', { method: 'GET', skipAuthRedirect: true }),

  logout: () => apiRequest('/auth/logout', { method: 'POST', skipAuthRedirect: true }),

  forgotPassword: ({ email, cedula, captcha_token, captcha_answer }) =>
    apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: { email, cedula, captcha_token, captcha_answer },
      skipAuthRedirect: true,
    }),

  resetPassword: ({ email, token, new_password }) =>
    apiRequest('/auth/reset-password', {
      method: 'POST',
      body: { email, token, new_password },
      skipAuthRedirect: true,
    }),

  changePassword: ({ current_password, new_password }) =>
    apiRequest('/auth/change-password', {
      method: 'POST',
      body: { current_password, new_password },
    }),

  getLegalDocuments: () =>
    apiRequest('/governance/legal-documents', { method: 'GET', skipAuthRedirect: true }),

  getTwoFactorStatus: () => apiRequest('/auth/2fa/status', { method: 'GET' }),
  setupTwoFactor: () => apiRequest('/auth/2fa/setup', { method: 'POST', body: {} }),
  verifyTwoFactorSetup: (code) =>
    apiRequest('/auth/2fa/verify-setup', { method: 'POST', body: { code } }),
  disableTwoFactor: (code) =>
    apiRequest('/auth/2fa/disable', { method: 'POST', body: { code } }),
  verifyTwoFactorLogin: ({ pending_2fa_token, code }) =>
    apiRequest('/auth/2fa/verify-login', {
      method: 'POST',
      body: { pending_2fa_token, code },
      skipAuthRedirect: true,
    }),
};
