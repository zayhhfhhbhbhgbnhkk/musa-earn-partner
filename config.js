// Musa Earn Partner - Firebase config (project: musa-whatsapp-bot, mep_* collections)
export const firebaseConfig = {
  apiKey: "AIzaSyCPQczy7UOuJOwd7MuMsgM8lELoS6VjPtE",
  authDomain: "musa-whatsapp-bot.firebaseapp.com",
  projectId: "musa-whatsapp-bot",
  storageBucket: "musa-whatsapp-bot.firebasestorage.app",
  messagingSenderId: "128619669418",
  appId: "1:128619669418:web:9fd8faddbe20da42422dd3"
};
export const ADMIN_WHATSAPP = "923438220191";
export const ADMIN_EMAIL = "admin@musaearnpartner.local";
export function adminPasswordFromPin(pin) {
  return "MEP-Admin-" + pin + "-ZaibPartner2026!";
}
export function emailFromUsername(u) {
  return u.trim().toLowerCase() + "@musaearnpartner.local";
}
