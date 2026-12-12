const TOKEN_KEY = 'campus_food_token'
const USER_KEY = 'campus_food_user'

function getToken() {
  return wx.getStorageSync(TOKEN_KEY) || ''
}

function getUser() {
  return wx.getStorageSync(USER_KEY) || null
}

function isLoggedIn() {
  return Boolean(getToken() && getUser())
}

function saveSession(payload) {
  wx.setStorageSync(TOKEN_KEY, payload.access_token)
  wx.setStorageSync(USER_KEY, payload.user)
}

function clearSession() {
  wx.removeStorageSync(TOKEN_KEY)
  wx.removeStorageSync(USER_KEY)
}

module.exports = {
  getToken,
  getUser,
  isLoggedIn,
  saveSession,
  clearSession
}

