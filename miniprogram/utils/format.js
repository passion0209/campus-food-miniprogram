function distanceLabel(distance) {
  if (distance < 1000) {
    return `${distance} m`
  }
  return `${(distance / 1000).toFixed(1)} km`
}

function dateLabel(value) {
  if (!value) {
    return ''
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${month}.${day}`
}

function categoryGlyph(category) {
  const glyphMap = {
    校内食堂: '食',
    校外正餐: '餐',
    小吃快餐: '餐',
    东二门夜市: '夜'
  }
  return glyphMap[category] || (category || '食').slice(0, 1)
}

function priceLabel(priceAvg) {
  if (priceAvg === null || priceAvg === undefined || Number.isNaN(Number(priceAvg))) {
    return '待定'
  }
  const n = Number(priceAvg)
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

function decorateShop(shop) {
  return {
    ...shop,
    glyph: categoryGlyph(shop.category),
    distanceLabel: distanceLabel(shop.distance),
    priceLabel: priceLabel(shop.price_avg),
    hasPrice: !(shop.price_avg === null || shop.price_avg === undefined || Number.isNaN(Number(shop.price_avg)))
  }
}

module.exports = {
  distanceLabel,
  dateLabel,
  categoryGlyph,
  priceLabel,
  decorateShop
}
