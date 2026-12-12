const api = require('../../utils/api')
const format = require('../../utils/format')

Page({
  data: {
    loading: true,
    error: '',
    home: null,
    keyword: '',
    budgetOptions: [20, 30, 45],
    selectedBudget: 30,
    tasteOptions: ['不限', '清淡', '微辣', '重辣', '甜口'],
    selectedTaste: '不限',
    recommendOpen: false,
    recommendLoading: false,
    recommendations: []
  },

  onLoad() {
    this.lastAuthChangedAt = getApp().globalData.authChangedAt
    this.loadHome()
  },

  onShow() {
    const app = getApp()
    if (app.globalData.authChangedAt !== this.lastAuthChangedAt) {
      this.lastAuthChangedAt = app.globalData.authChangedAt
      this.loadHome()
    }
  },

  onPullDownRefresh() {
    this.loadHome().finally(() => wx.stopPullDownRefresh())
  },

  loadHome() {
    this.setData({ loading: true, error: '' })
    return api.getHome()
      .then((data) => {
        const home = {
          ...data,
          recommendations: data.recommendations.map(format.decorateShop),
          hot_shops: data.hot_shops.map(format.decorateShop)
        }
        this.setData({ home, loading: false })
      })
      .catch((error) => {
        this.setData({ loading: false, error: api.friendlyError(error) })
      })
  },

  handleKeywordInput(event) {
    this.setData({ keyword: event.detail.value })
  },

  submitSearch() {
    const keyword = this.data.keyword.trim()
    getApp().globalData.listIntent = {
      keyword,
      category: '全部'
    }
    wx.switchTab({
      url: '/pages/list/list'
    })
  },

  goList() {
    getApp().globalData.listIntent = {
      keyword: '',
      category: '全部'
    }
    wx.switchTab({ url: '/pages/list/list' })
  },

  selectCategory(event) {
    getApp().globalData.listIntent = {
      keyword: '',
      category: event.currentTarget.dataset.category
    }
    wx.switchTab({
      url: '/pages/list/list'
    })
  },

  openShop(event) {
    wx.navigateTo({ url: `/pages/detail/detail?id=${event.detail.id}` })
  },

  openShopDirect(event) {
    wx.navigateTo({ url: `/pages/detail/detail?id=${event.currentTarget.dataset.id}` })
  },

  goMap() {
    wx.navigateTo({ url: '/pages/map/map' })
  },

  openRecommend() {
    this.setData({ recommendOpen: true })
  },

  closeRecommend() {
    this.setData({ recommendOpen: false })
  },

  stopBubble() {},

  selectBudget(event) {
    this.setData({ selectedBudget: Number(event.currentTarget.dataset.value) })
  },

  selectTaste(event) {
    this.setData({ selectedTaste: event.currentTarget.dataset.value })
  },

  requestRecommendation() {
    if (this.data.recommendLoading) {
      return
    }
    this.setData({ recommendLoading: true, recommendations: [] })
    api.recommend({
      budget: this.data.selectedBudget,
      taste: this.data.selectedTaste
    })
      .then((data) => {
        this.setData({
          recommendLoading: false,
          recommendations: data.items.map(format.decorateShop)
        })
      })
      .catch((error) => {
        this.setData({ recommendLoading: false })
        wx.showToast({ title: api.friendlyError(error), icon: 'none' })
      })
  },

  retry() {
    this.loadHome()
  },

  onShareAppMessage() {
    return {
      title: '校园觅食｜下课去哪吃',
      path: '/pages/home/home'
    }
  }
})

