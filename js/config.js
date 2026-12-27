/* Velnor weboldal – beállítások.
   crmEndpoint: a Velnor CRM ajánlatkérés-fogadó címe (Supabase Edge Function „crm-web”).
   liveHosts: a weboldal élő címei – csak ezekről megy ki kérés (máshol, pl. előnézetben, próbaüzem). */
window.VELNOR = {
  crmEndpoint: 'https://uwwolpmbnezqacpkzcnw.supabase.co/functions/v1/crm-web',
  formOpen: false,        // true = a weboldal űrlapja élesben küld a CRM-be (a cégbejegyzés és a cégadatok után kapcsoljuk be)
  liveHosts: ['velnor.hu', 'www.velnor.hu', 'velnor-web.netlify.app'],
  email: 'info@velnor.hu',
  phone: '+36 70 802 5949',
  phoneHref: 'tel:+36708025949',
  whatsapp: '',
  messenger: '',          // pl. https://m.me/velnor – a Facebook-oldal elkészülte után
  facebook: '', instagram: '', tiktok: '', youtube: ''
};
