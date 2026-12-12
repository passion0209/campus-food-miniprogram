const api = require('../../utils/api')
const session = require('../../utils/session')

const CATEGORIES = ['校内食堂', '校外正餐', '小吃快餐', '东二门夜市']

Page({
  data: {
    categories: CATEGORIES,
    categoryIndex: 1,
    form: {
      name: '',
      address: '',
      tags: '',
      description: '',
      distance: 800
    },
    submitting: false
  },

  onLoad() {
    if (!session.isLoggedIn()) {
      wx.navigateTo({ url: '/pages/login/login?from=submit' })
    }
  },

  handleInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({ [`form.${field}`]: event.detail.value })
  },

  selectCategory(event) {
    this.setData({ categoryIndex: Number(event.detail.value) })
  },

  submit() {
    if (this.data.submitting) {
      return
    }
    const form = this.data.form
    const name = form.name.trim()
    const address = form.address.trim()
    const description = form.description.trim()

    if (name.length < 2) {
      wx.showToast({ title: '请填写店铺名称', icon: 'none' })
      return
    }
    if (address.length < 2) {
      wx.showToast({ title: '请填写店铺地址或位置', icon: 'none' })
      return
    }
    if (description.length < 2) {
      wx.showToast({ title: '简单介绍一下这家店', icon: 'none' })
      return
    }

    const tags = form.tags.split(/[,，、\s]+/).filter(Boolean).slice(0, 5)
    const distance = Number(form.distance) || 800

    this.setData({ submitting: true })
    api.createSubmission({
      name,
      category: CATEGORIES[this.data.categoryIndex],
      address,
      tags,
      description,
      distance
    })
      .then(() => {
        this.setData({ submitting: false })
        wx.showToast({ title: '投稿已提交，待审核' })
        setTimeout(() => {
          wx.redirectTo({ url: '/pages/my-submissions/my-submissions' })
        }, 600)
      })
      .catch((error) => {
        this.setData({ submitting: false })
        wx.showToast({ title: api.friendlyError(error), icon: 'none' })
      })
  }
})
