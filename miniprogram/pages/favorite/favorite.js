const api = require('../../utils/api')
const format = require('../../utils/format')
const session = require('../../utils/session')

Page({
  data: {
    authenticated: true,
    loading: true,
    error: '',
    shops: []
  },

  onShow() {
    if (!session.isLoggedIn()) {
      this.setData({
        authenticated: false,
        loading: false,
        shops: []
      })
      return
    }
    this.setData({ authenticated: true })
    this.loadFavorites()
  },

  onPullDownRefresh() {
    if (!this.data.authenticated) {
      wx.stopPullDownRefresh()
      return
    }
    this.loadFavorites().finally(() => wx.stopPullDownRefresh())
  },

  loadFavorites() {
    this.setData({ loading: true, error: '' })
    return api.getFavorites()
      .then((result) => {
        this.setData({
          loading: false,
          shops: result.items.map(format.decorateShop)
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
    wx.navigateTo({ url: '/pages/login/login' })
  },

  openShop(event) {
    wx.navigateTo({
      url: `/pages/detail/detail?id=${event.detail.id}`
    })
  },

  removeFavorite(event) {
    const shopId = Number(event.detail.id)
    api.removeFavorite(shopId)
      .then(() => {
        const shops = this.data.shops.filter((shop) => shop.id !== shopId)
        this.setData({ shops })
        wx.showToast({ title: '已移出收藏', icon: 'none' })
      })
      .catch((error) => {
        wx.showToast({ title: api.friendlyError(error), icon: 'none' })
      })
  },

  goShopping() {
    wx.switchTab({ url: '/pages/list/list' })
  },

  retry() {
    this.loadFavorites()
  }
})
