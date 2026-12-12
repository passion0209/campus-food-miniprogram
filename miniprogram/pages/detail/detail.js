const api = require('../../utils/api')
const format = require('../../utils/format')
const session = require('../../utils/session')

Page({
  data: {
    loading: true,
    error: '',
    shop: null,
    recommends: [],
    favoriteBusy: false,
    recommendBusy: false,
    recommendOpen: false,
    recommendContent: '',
    recommendLength: 0,
    recommendSubmitting: false
  },

  onLoad(options) {
    this.shopId = Number(options.id)
    this.lastAuthChangedAt = getApp().globalData.authChangedAt
    if (!this.shopId) {
      this.setData({ loading: false, error: '店铺参数无效，请返回后重新选择。' })
      return
    }
    this.loadShop()
  },

  onShow() {
    const app = getApp()
    if (this.shopId && app.globalData.authChangedAt !== this.lastAuthChangedAt) {
      this.lastAuthChangedAt = app.globalData.authChangedAt
      this.loadShop()
    }
  },

  loadShop() {
    this.setData({ loading: true, error: '' })
    return api.getShop(this.shopId)
      .then((data) => {
        const shop = format.decorateShop(data)
        const recommends = (data.recommends || []).map((item) => ({
          ...item,
          initial: (item.user_name || '客').slice(0, 1),
          dateLabel: format.dateLabel(item.created_at)
        }))
        this.setData({
          shop,
          recommends,
          loading: false
        })
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: api.friendlyError(error)
        })
      })
  },

  requireLogin() {
    if (session.isLoggedIn()) {
      return true
    }
    wx.navigateTo({ url: '/pages/login/login' })
    return false
  },

  toggleFavorite() {
    if (this.data.favoriteBusy || !this.data.shop || !this.requireLogin()) {
      return
    }
    const nextFavorite = !this.data.shop.is_favorite
    this.setData({ favoriteBusy: true })
    const action = nextFavorite
      ? api.addFavorite(this.shopId)
      : api.removeFavorite(this.shopId)

    action
      .then(() => {
        this.setData({
          'shop.is_favorite': nextFavorite,
          favoriteBusy: false
        })
        wx.showToast({
          title: nextFavorite ? '已加入收藏' : '已取消收藏',
          icon: 'none'
        })
      })
      .catch((error) => {
        this.setData({ favoriteBusy: false })
        wx.showToast({ title: api.friendlyError(error), icon: 'none' })
      })
  },

  openLocation() {
    if (!this.data.shop) {
      return
    }
    wx.openLocation({
      longitude: this.data.shop.longitude,
      latitude: this.data.shop.latitude,
      name: this.data.shop.name,
      address: this.data.shop.address,
      scale: 17
    })
  },

  copyAddress() {
    if (!this.data.shop) {
      return
    }
    wx.setClipboardData({ data: this.data.shop.address })
  },

  openRecommend() {
    if (!this.requireLogin()) {
      return
    }
    this.setData({
      recommendOpen: true,
      recommendContent: '',
      recommendLength: 0
    })
  },

  closeRecommend() {
    if (this.data.recommendSubmitting) {
      return
    }
    this.setData({ recommendOpen: false })
  },

  stopBubble() {},

  handleRecommendInput(event) {
    const recommendContent = event.detail.value
    this.setData({
      recommendContent,
      recommendLength: recommendContent.length
    })
  },

  toggleRecommend() {
    if (this.data.recommendBusy || !this.data.shop || !this.requireLogin()) {
      return
    }
    const nextRecommended = !this.data.shop.is_recommended
    if (nextRecommended) {
      this.openRecommend()
      return
    }
    this.setData({ recommendBusy: true })
    api.removeRecommendation(this.shopId)
      .then(() => {
        this.setData({
          'shop.is_recommended': false,
          recommendBusy: false
        })
        wx.showToast({ title: '已取消推荐', icon: 'none' })
        this.loadShop()
      })
      .catch((error) => {
        this.setData({ recommendBusy: false })
        wx.showToast({ title: api.friendlyError(error), icon: 'none' })
      })
  },

  submitRecommend() {
    if (this.data.recommendSubmitting) {
      return
    }
    const content = this.data.recommendContent.trim()
    if (content.length < 2) {
      wx.showToast({ title: '请至少写 2 个字', icon: 'none' })
      return
    }
    if (content.length > 120) {
      wx.showToast({ title: '推荐理由不能超过 120 个字', icon: 'none' })
      return
    }

    this.setData({ recommendSubmitting: true })
    api.addRecommendation(this.shopId, { reason: content })
      .then(() => {
        this.setData({
          recommendSubmitting: false,
          recommendOpen: false,
          recommendContent: '',
          recommendLength: 0
        })
        wx.showToast({ title: '推荐已发布' })
        this.loadShop()
      })
      .catch((error) => {
        this.setData({ recommendSubmitting: false })
        wx.showToast({ title: api.friendlyError(error), icon: 'none' })
      })
  },

  retry() {
    this.loadShop()
  },

  onShareAppMessage() {
    const shop = this.data.shop
    return {
      title: shop ? `${shop.name}｜校园觅食` : '校园觅食',
      path: `/pages/detail/detail?id=${this.shopId}`
    }
  }
})
