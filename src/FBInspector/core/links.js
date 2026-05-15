const stripActPrefix = (value) => String(value || '').replace(/^act_/i, '');

export const links = {
  normalizeActId: stripActPrefix,

  adAccountAdsManager(actId) {
    const act = stripActPrefix(actId);
    return act ? `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${act}` : null;
  },

  adAccountBilling(actId) {
    const act = stripActPrefix(actId);
    return act ? `https://www.facebook.com/ads/manager/account_settings/account_billing/?act=${act}` : null;
  },

  adAccountSettings(actId) {
    const act = stripActPrefix(actId);
    return act ? `https://www.facebook.com/ads/manager/account_settings/?act=${act}` : null;
  },

  adAccountQuality(actId) {
    const act = stripActPrefix(actId);
    return act ? `https://www.facebook.com/accountquality/advertiser/${act}/` : null;
  },

  businessSettings(businessId) {
    return businessId
      ? `https://business.facebook.com/latest/settings/business_info?business_id=${businessId}`
      : null;
  },

  businessHome(businessId) {
    return businessId ? `https://business.facebook.com/home?business_id=${businessId}` : null;
  },

  page(pageId) {
    return pageId ? `https://www.facebook.com/${pageId}` : null;
  },

  adInAdsManager(actId, adId) {
    const act = stripActPrefix(actId);
    return act && adId
      ? `https://adsmanager.facebook.com/adsmanager/manage/ads?act=${act}&selected_ad_ids=${adId}`
      : null;
  }
};
