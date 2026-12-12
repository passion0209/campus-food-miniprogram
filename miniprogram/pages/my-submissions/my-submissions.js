const api = require('../../utils/api')
const format = require('../../utils/format')
const session = require('../../utils/session')

const STATUS_TEXT = {
  pending: '待审核',
  approved: '已通过',
  rejected: '未通过'
}

Page({
  data: {
    authenticated: true,
    loading: true,
    error: '',
    submissions: []
  },

  onShow() {
    if (!session.isLoggedIn()) {
      this.setData({ authenticated: false, loading: false, submissions: [] })
      return
    }
    this.setData({ authenticated: true })
    this.loadSubmissions()
  },

  loadSubmissions() {
    this.setData({ loading: true, error: '' })
    api.getMySubmissions()
      .then((result) => {
        const submissions = (result.items || []).map((item) => ({
          ...item,
          statusText: STATUS_TEXT[item.status] || item.status,
          dateLabel: format.dateLabel(item.created_at)
        }))
        this.setData({ loading: false, submissions })
      })
      .catch((error) => {
        if (error.statusCode === 401) {
          getApp().clearSession()
          this.setData({ authenticated: false, loading: false })
          return
        }
        this.setData({ loading: false, error: api.friendlyError(error) })
      })
  },

  goSubmit() {
    wx.navigateTo({ url: '/pages/submit/submit' })
  },

  retry() {
    this.loadSubmissions()
  }
})
