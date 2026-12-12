const api = require('../../utils/api')
const format = require('../../utils/format')

const PAGE_SIZE = 10
const PRICE_OPTIONS = [
  { label: '不限', min: null, max: null },
  { label: '¥15 以内', min: null, max: 15 },
  { label: '¥16 - 25', min: 16, max: 25 },
  { label: '¥26 - 40', min: 26, max: 40 },
  { label: '¥40 以上', min: 40, max: null }
]
const DISTANCE_OPTIONS = [
  { label: '不限', value: null },
  { label: '500 m 内', value: 500 },
  { label: '1 km 内', value: 1000 }
]
const SORT_OPTIONS = [
  { label: '综合推荐', value: 'recommended' },
  { label: '推荐最多', value: 'popular' },
  { label: '距离最近', value: 'distance' },
  { label: '价格从低到高', value: 'price_asc' }
]

Page({
  data: {
    loading: true,
    loadingMore: false,
    error: '',
    shops: [],
    categories: [],
    keyword: '',
    category: '全部',
    sort: 'recommended',
    sortOptions: SORT_OPTIONS,
    priceOptions: PRICE_OPTIONS,
    distanceOptions: DISTANCE_OPTIONS,
    priceIndex: 0,
    distanceIndex: 0,
    filterOpen: false,
    filterCount: 0,
    total: 0,
    page: 1,
    hasMore: false
  },

  onLoad(options) {
    this.requestSequence = 0
    this.lastAuthChangedAt = getApp().globalData.authChangedAt
    this.setData({
      keyword: options.keyword ? decodeURIComponent(options.keyword) : '',
      category: options.category ? decodeURIComponent(options.category) : '全部'
    })
    this.loadCategories()
    if (!getApp().globalData.listIntent) {
      this.loadShops(true)
    }
  },

  onShow() {
    const app = getApp()
    if (app.globalData.listIntent) {
      const intent = app.globalData.listIntent
      app.globalData.listIntent = null
      this.setData({
        keyword: intent.keyword || '',
        category: intent.category || '全部',
        sort: 'recommended',
        priceIndex: 0,
        distanceIndex: 0,
        filterCount: 0
      })
      this.loadShops(true)
      return
    }
    if (app.globalData.authChangedAt !== this.lastAuthChangedAt) {
      this.lastAuthChangedAt = app.globalData.authChangedAt
      this.loadShops(true)
    }
  },

  onPullDownRefresh() {
    this.loadShops(true).finally(() => wx.stopPullDownRefresh())
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loadingMore) {
      this.loadShops(false)
    }
  },

  loadCategories() {
    api.getHome()
      .then((home) => {
        this.setData({ categories: home.categories || [] })
      })
      .catch(() => {
        this.setData({ categories: [] })
      })
  },

  buildParams(page) {
    const price = PRICE_OPTIONS[this.data.priceIndex]
    const distance = DISTANCE_OPTIONS[this.data.distanceIndex]
    const params = {
      page,
      page_size: PAGE_SIZE,
      sort: this.data.sort
    }
    if (this.data.keyword.trim()) {
      params.keyword = this.data.keyword.trim()
    }
    if (this.data.category !== '全部') {
      params.category = this.data.category
    }
    if (price.min !== null) {
      params.price_min = price.min
    }
    if (price.max !== null) {
      params.price_max = price.max
    }
    if (distance.value !== null) {
      params.distance_max = distance.value
    }
    return params
  },

  loadShops(reset) {
    const nextPage = reset ? 1 : this.data.page + 1
    this.requestSequence += 1
    const sequence = this.requestSequence
    this.setData(reset ? { loading: true, error: '' } : { loadingMore: true })

    return api.getShops(this.buildParams(nextPage))
      .then((result) => {
        if (sequence !== this.requestSequence) {
          return
        }
        const items = result.items.map(format.decorateShop)
        this.setData({
          loading: false,
          loadingMore: false,
          error: '',
          shops: reset ? items : this.data.shops.concat(items),
          total: result.total,
          page: result.page,
          hasMore: result.has_more
        })
      })
      .catch((error) => {
        if (sequence !== this.requestSequence) {
          return
        }
        this.setData({
          loading: false,
          loadingMore: false,
          error: api.friendlyError(error)
        })
      })
  },

  handleKeywordInput(event) {
    this.setData({ keyword: event.detail.value })
  },

  submitSearch() {
    this.loadShops(true)
  },

  selectCategory(event) {
    const category = event.currentTarget.dataset.category
    if (category === this.data.category) {
      return
    }
    this.setData({ category })
    this.loadShops(true)
  },

  selectSort(event) {
    const sort = event.currentTarget.dataset.value
    if (sort === this.data.sort) {
      return
    }
    this.setData({ sort })
    this.loadShops(true)
  },

  openFilter() {
    this.draftPriceIndex = this.data.priceIndex
    this.draftDistanceIndex = this.data.distanceIndex
    this.setData({
      filterOpen: true,
      draftPriceIndex: this.draftPriceIndex,
      draftDistanceIndex: this.draftDistanceIndex
    })
  },

  closeFilter() {
    this.setData({ filterOpen: false })
  },

  stopBubble() {},

  selectDraftPrice(event) {
    this.draftPriceIndex = Number(event.currentTarget.dataset.index)
    this.setData({ draftPriceIndex: this.draftPriceIndex })
  },

  selectDraftDistance(event) {
    this.draftDistanceIndex = Number(event.currentTarget.dataset.index)
    this.setData({ draftDistanceIndex: this.draftDistanceIndex })
  },

  applyFilter() {
    const filterCount =
      (this.draftPriceIndex ? 1 : 0) + (this.draftDistanceIndex ? 1 : 0)
    this.setData({
      priceIndex: this.draftPriceIndex,
      distanceIndex: this.draftDistanceIndex,
      filterCount,
      filterOpen: false
    })
    this.loadShops(true)
  },

  resetFilter() {
    this.draftPriceIndex = 0
    this.draftDistanceIndex = 0
    this.setData({
      draftPriceIndex: 0,
      draftDistanceIndex: 0
    })
  },

  clearAll() {
    this.draftPriceIndex = 0
    this.draftDistanceIndex = 0
    this.setData({
      keyword: '',
      category: '全部',
      sort: 'recommended',
      priceIndex: 0,
      distanceIndex: 0,
      filterCount: 0
    })
    this.loadShops(true)
  },

  openShop(event) {
    wx.navigateTo({ url: `/pages/detail/detail?id=${event.detail.id}` })
  },

  goMap() {
    wx.navigateTo({ url: '/pages/map/map' })
  },

  retry() {
    this.loadShops(true)
  },

  onShareAppMessage() {
    return {
      title: '校园觅食｜附近店铺',
      path: '/pages/list/list'
    }
  }
})
