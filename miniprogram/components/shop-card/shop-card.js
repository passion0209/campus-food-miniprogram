Component({
  properties: {
    shop: {
      type: Object,
      value: {}
    },
    actionLabel: {
      type: String,
      value: ''
    }
  },

  methods: {
    handleSelect() {
      this.triggerEvent('select', { id: this.data.shop.id })
    },

    handleAction() {
      this.triggerEvent('action', { id: this.data.shop.id })
    }
  }
})

