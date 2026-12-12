const api = require('../../utils/api')
const format = require('../../utils/format')
const session = require('../../utils/session')

Page({
  data: {
    authenticated: false,
    loading: false,
    error: '',
    user: null,
    avatarText: '',
    stats: {
      favorite_count: 0,
      recommend_count: 0
    },
    recommends: []
  },

  onShow() {
    const authenticated = session.isLoggedIn()
    this.setData({ authenticated })
    if (authenticated) {
      this.loadProfile()
    } else {
      this.setData({
        loading: false,
        error: '',
        user: null,
        stats: { favorite_count: 0, recommend_count: 0 },
        recommends: []
      })
    }
  },

  onPullDownRefresh() {
    if (!this.data.authenticated) {
      wx.stopPullDownRefresh()
      return
    }
    this.loadProfile().finally(() => wx.stopPullDownRefresh())
  },

  loadProfile() {
    this.setData({ loading: true, error: '' })
    return api.getProfile()
      .then((profile) => {
        const recommends = (profile.latest_recommends || []).map((item) => ({
          ...item,
          dateLabel: format.dateLabel(item.created_at)
        }))
        this.setData({
          loading: false,
          authenticated: true,
          user: profile.user,
          avatarText: (profile.user.nickname || '我').slice(0, 1),
          stats: profile.stats,
          recommends
        })
      })
      .catch((error) => {
        if (error.statusCode === 401) {
          getApp().clearSession()
          this.setData({ authenticated: false, loading: false })
          return
        }
        this.setData({
          loading: false,
          error: api.friendlyError(error)
        })
      })
  },

  openLogin() {
    wx.navigateTo({ url: '/pages/login/login?from=profile' })
  },

  openFavorites() {
    wx.navigateTo({ url: '/pages/favorite/favorite' })
  },

  openShop(event) {
    wx.navigateTo({
      url: `/pages/detail/detail?id=${event.currentTarget.dataset.shopId}`
    })
  },

  goSubmit() {
    if (!this.requireLogin()) {
      return
    }
    wx.navigateTo({ url: '/pages/submit/submit' })
  },

  goMySubmissions() {
    if (!this.requireLogin()) {
      return
    }
    wx.navigateTo({ url: '/pages/my-submissions/my-submissions' })
  },

  requireLogin() {
    if (session.isLoggedIn()) {
      return true
    }
    wx.navigateTo({ url: '/pages/login/login' })
    return false
  },

  logout() {
    wx.showModal({
      title: '退出登录？',
      content: '退出后仍然可以浏览店铺，收藏和推荐需要重新登录。',
      confirmText: '退出',
      success: (result) => {
        if (!result.confirm) {
          return
        }
        getApp().clearSession()
        this.setData({
          authenticated: false,
          user: null,
          recommends: [],
          stats: { favorite_count: 0, recommend_count: 0 }
        })
      }
    })
  },

  retry() {
    this.loadProfile()
  },

  onShareAppMessage() {
    return {
      title: '校园觅食｜下课去哪吃',
      path: '/pages/home/home'
    }
  }
})
