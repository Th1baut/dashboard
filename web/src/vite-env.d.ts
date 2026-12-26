/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AGENDA_ECRITURE?: string; // '1' = écriture d'agenda active (build du NAS seulement)
  readonly VITE_MOOD_URL?: string; // URL du Google Apps Script qui reçoit les notes d'humeur
}
