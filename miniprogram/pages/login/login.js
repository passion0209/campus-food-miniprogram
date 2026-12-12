const api = require('../../utils/api')

Page({
  data: {
    mode: 'login',
    studentId: '',
    password: '',
    nickname: '',
    submitting: false,
    error: ''
  },

  onLoad(options) {
    this.from = options.from || ''
  },

  switchMode(event) {
    if (this.data.submitting) {
      return
    }
    const mode = event.currentTarget.dataset.mode
    if (mode === this.data.mode) {
      return
    }
    this.setData({ mode, error: '' })
  },

  handleStudentId(event) {
    this.setData({ studentId: event.detail.value.trim(), error: '' })
  },

  handlePassword(event) {
    this.setData({ password: event.detail.value, error: '' })
  },

  handleNickname(event) {
    this.setData({ nickname: event.detail.value, error: '' })
  },

  fillDemoAccount() {
    this.setData({
      mode: 'login',
      studentId: '20240001',
      password: '123456',
      error: ''
    })
  },

  validate() {
    const studentId = this.data.studentId.trim()
    const password = this.data.password
    const nickname = this.data.nickname.trim()
    if (!/^[A-Za-z0-9]{4,20}$/.test(studentId)) {
      return '学号需为 4-20 位字母或数字'
    }
    if (password.length < 6 || password.length > 32) {
      return '密码长度需为 6-32 位'
    }
    if (this.data.mode === 'register' && (nickname.length < 2 || nickname.length > 16)) {
      return '昵称长度需为 2-16 个字符'
    }
    return ''
  },

  submit() {
    if (this.data.submitting) {
      return
    }
    const validationError = this.validate()
    if (validationError) {
      this.setData({ error: validationError })
      return
    }

    this.setData({ submitting: true, error: '' })
    const payload = {
      student_id: this.data.studentId.trim(),
      password: this.data.password
    }
    if (this.data.mode === 'register') {
      payload.nickname = this.data.nickname.trim()
    }
    const action = this.data.mode === 'register'
      ? api.register(payload)
      : api.login(payload)

    action
      .then((result) => {
        getApp().setSession(result)
        wx.showToast({ title: this.data.mode === 'register' ? '注册成功' : '登录成功' })
        setTimeout(() => this.finishLogin(), 350)
      })
      .catch((error) => {
        this.setData({
          submitting: false,
          error: api.friendlyError(error)
        })
      })
  },

  finishLogin() {
    const pages = getCurrentPages()
    if (this.from === 'profile' || pages.length <= 1) {
      wx.switchTab({ url: '/pages/profile/profile' })
      return
    }
    wx.navigateBack()
  },

  goHome() {
    wx.switchTab({ url: '/pages/home/home' })
  }
})
