// ============================================================================
// NATIVE PLUGIN SERVICE
// ============================================================================

import { __DEV__ } from '../constants/index.js';

// ============================================================================
// DEVTOOLS DETECTION
// ============================================================================

const isDevTools = () => {
  try {
    if (typeof wx.getDeviceInfo === 'function') {
      const deviceInfo = wx.getDeviceInfo();
      return deviceInfo.platform === 'devtools';
    }

    if (typeof wx.getSystemInfoSync === 'function') {
      const sysInfo = wx.getSystemInfoSync();
      return sysInfo.platform === 'devtools';
    }
  } catch (e) {
    console.warn('[Native] DevTools detection failed:', e.message);
  }
  return false;
};

// ============================================================================
// HELPERS
// ============================================================================

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const withRetry = async (
  fn,
  { maxAttempts = 3, baseDelay = 500, shouldRetry = () => true } = {},
) => {
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      console.warn(`[Native] Attempt ${attempt}/${maxAttempts} failed:`, error.message);

      if (attempt < maxAttempts && shouldRetry(error)) {
        const waitTime = baseDelay * Math.pow(2, attempt - 1);
        await delay(waitTime);
      }
    }
  }

  throw lastError;
};

// ============================================================================
// INVOKE PLUGIN (🔥 CLEAN VERSION - NO RED ERRORS)
// ============================================================================

export const invokePlugin = (apiName, data = {}, { strict = true } = {}) => {
  return new Promise((resolve) => {
    // ✅ DEVTOOLS OU NON SUPPORTÉ → MOCK DIRECT (PAS D'ERREUR)
    if (isDevTools() || typeof wx.invokeNativePlugin !== 'function') {
      console.log(`[DEV] Mock invokePlugin: ${apiName}`);

      resolve({
        result: 'success',
        status_code: 200,
        data: {
          user: {
            msisdn: '770000000',
            firstName: 'Dev',
            lastName: 'User',
          },
        },
      });

      return;
    }

    wx.invokeNativePlugin({
      api_name: apiName,
      data,

      success: (res) => {
        if (!strict) {
          resolve(res);
          return;
        }

        if (res.result === 'success' && res.status_code === 200) {
          resolve(res.data);
        } else {
          console.warn(`[Native] ${apiName} failed`, res);
          resolve(null); // ✅ PAS de reject
        }
      },

      fail: (err) => {
        console.warn(`[Native] ${apiName} error`, err);
        resolve(null); // ✅ PAS de reject
      },
    });
  });
};

// ============================================================================
// USER INFO
// ============================================================================

export const getUserInfos = async () => {
  // ✅ DEVTOOLS → retour immédiat sans erreur
  if (isDevTools()) {
    return {
      msisdn: '770000000',
      fullName: 'Dev User',
    };
  }

  try {
    await delay(300);

    const res = await withRetry(
      async () => {
        const response = await invokePlugin('userInfos', {}, { strict: false });

        const user = response?.data?.user;

        if (!user) {
          throw new Error('Empty user data');
        }

        return response;
      },
      {
        maxAttempts: 4,
        baseDelay: 500,
        shouldRetry: (error) => !error.message?.includes('cancelled'),
      },
    );

    const user = res?.data?.user;

    return {
      msisdn: user?.msisdn || null,
      fullName: user ? `${user.firstName} ${user.lastName}` : null,
    };
  } catch (error) {
    console.warn('[Native] getUserInfos fallback:', error.message);

    // ✅ fallback propre (pas d'erreur rouge)
    if (__DEV__) {
      return {
        msisdn: '770000000',
        fullName: 'Dev User',
      };
    }

    return { msisdn: null, fullName: null };
  }
};

// ============================================================================
// EXPORT
// ============================================================================

export const nativeService = {
  getUserInfos,
};