// Rates are prices, not exchange rates. Preserve the denomination on every invoice.
module.exports = function localRate(gym, settings) {
  const currency = gym.currency || settings.currency;
  const customRate = gym.billingRate != null && (gym.billingRateCurrency || settings.currency) === currency;
  const rate = customRate ? gym.billingRate : currency === settings.currency ? settings.pricePerMember : null;
  return { currency, customRate, rate };
};
