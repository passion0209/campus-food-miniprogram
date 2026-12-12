const { BASE_URL, REQUEST_TIMEOUT } = require('./config')
const session = require('./session')

function normalizeError(response) {
  let detail = '请求失败，请稍后重试'
  if (response && response.data && response.data.detail) {
    if (Array.isArray(response.data.detail)) {
      detail = response.data.detail[0].msg || detail
    } else {
      detail = response.data.detail
    }
  }
  const error = new Error(detail)
  error.statusCode = response ? response.statusCode : 0
  return error
}

function request(options) {
  const token = session.getToken()
  const header = {
    'content-type': 'application/json'
  }
  if (token) {
    header.Authorization = `Bearer ${token}`
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url: `${BASE_URL}${options.url}`,
      method: options.method || 'GET',
      data: options.data || {},
      header,
      timeout: REQUEST_TIMEOUT,
      success(response) {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data)
          return
        }
        if (response.statusCode === 401) {
          session.clearSession()
          const app = getApp()
          if (app) {
            app.globalData.user = null
            app.globalData.authChangedAt = Date.now()
          }
        }
        reject(normalizeError(response))
      },
      fail() {
        const error = new Error('网络连接失败，请检查后端是否启动')
        error.statusCode = 0
        reject(error)
      }
    })
  })
}

function login(data) {
  return request({ url: '/api/auth/login', method: 'POST', data })
}

function register(data) {
  return request({ url: '/api/auth/register', method: 'POST', data })
}

function getHome() {
  return request({ url: '/api/home' })
}

function getShops(params) {
  return request({ url: '/api/shops', data: params })
}

function getShop(id) {
  return request({ url: `/api/shops/${id}` })
}

function getProfile() {
  return request({ url: '/api/profile' })
}

function getFavorites() {
  return request({ url: '/api/favorites' })
}

function addFavorite(shopId) {
  return request({ url: `/api/favorites/${shopId}`, method: 'POST' })
}

function removeFavorite(shopId) {
  return request({ url: `/api/favorites/${shopId}`, method: 'DELETE' })
}

function addRecommendation(shopId, data) {
  return request({ url: `/api/shops/${shopId}/recommendations`, method: 'POST', data })
}

function removeRecommendation(shopId) {
  return request({ url: `/api/shops/${shopId}/recommendations`, method: 'DELETE' })
}

function getMyRecommendations() {
  return request({ url: '/api/my-recommendations' })
}

function createSubmission(data) {
  return request({ url: '/api/submissions', method: 'POST', data })
}

function getMySubmissions() {
  return request({ url: '/api/my-submissions' })
}

function recommend(params) {
  return request({ url: '/api/recommend', data: params })
}

function friendlyError(error) {
  if (!error) {
    return '操作失败，请稍后重试'
  }
  return error.message || '操作失败，请稍后重试'
}

module.exports = {
  login,
  register,
  getHome,
  getShops,
  getShop,
  getProfile,
  getFavorites,
  addFavorite,
  removeFavorite,
  addRecommendation,
  removeRecommendation,
  getMyRecommendations,
  createSubmission,
  getMySubmissions,
  recommend,
  friendlyError
}
