const session = require('./utils/session')

App({
  globalData: {
    user: null,
    authChangedAt: 0,
    listIntent: null
  },

  onLaunch() {
    this.globalData.user = session.getUser()
  },

  setSession(payload) {
    session.saveSession(payload)
    this.globalData.user = payload.user
    this.globalData.authChangedAt = Date.now()
  },

  clearSession() {
    session.clearSession()
    this.globalData.user = null
    this.globalData.authChangedAt = Date.now()
  }
})

