const api = require('../../utils/api')
const format = require('../../utils/format')

Page({
  data: {
    loading: true,
    error: '',
    shops: [],
    markers: [],
    selectedShop: null,
    centerLongitude: 120.016255,
    centerLatitude: 30.292797
  },

  onLoad() {
    this.loadShops()
  },

  loadShops() {
    this.setData({ loading: true, error: '' })
    api.getShops({ page_size: 30, sort: 'distance' })
      .then((result) => {
        const shops = result.items.map(format.decorateShop)
        const markers = shops.map((shop) => ({
          id: shop.id,
          longitude: shop.longitude,
          latitude: shop.latitude,
          iconPath: '/assets/map-marker.png',
          width: 30,
          height: 38,
          callout: {
            content: shop.hasPrice ? `${shop.name} · ¥${shop.priceLabel}` : shop.name,
            color: '#29251f',
            fontSize: 12,
            borderRadius: 6,
            bgColor: '#fffdf8',
            padding: 8,
            display: 'BYCLICK'
          }
        }))
        this.setData({
          loading: false,
          shops,
          markers,
          selectedShop: shops.length ? shops[0] : null,
          centerLongitude: shops.length ? shops[0].longitude : 120.016255,
          centerLatitude: shops.length ? shops[0].latitude : 30.292797
        })
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: api.friendlyError(error)
        })
      })
  },

  handleMarkerTap(event) {
    const id = Number(event.detail.markerId)
    const selectedShop = this.data.shops.find((shop) => shop.id === id)
    if (!selectedShop) {
      return
    }
    this.setData({
      selectedShop,
      centerLongitude: selectedShop.longitude,
      centerLatitude: selectedShop.latitude
    })
  },

  selectShop(event) {
    const id = Number(event.currentTarget.dataset.id)
    const selectedShop = this.data.shops.find((shop) => shop.id === id)
    if (!selectedShop) {
      return
    }
    this.setData({
      selectedShop,
      centerLongitude: selectedShop.longitude,
      centerLatitude: selectedShop.latitude
    })
  },

  openDetail() {
    if (!this.data.selectedShop) {
      return
    }
    wx.navigateTo({
      url: `/pages/detail/detail?id=${this.data.selectedShop.id}`
    })
  },

  openLocation() {
    const shop = this.data.selectedShop
    if (!shop) {
      return
    }
    wx.openLocation({
      longitude: shop.longitude,
      latitude: shop.latitude,
      name: shop.name,
      address: shop.address,
      scale: 17
    })
  },

  retry() {
    this.loadShops()
  }
})
