export type Lang = 'en' | 'fr';
export type L10n<T = string> = { en: T; fr: T };

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

/** Absolute site path for a route, e.g. href('research/', 'fr') -> /portfolio/fr/research/ */
export function href(path = '', lang: Lang = 'en'): string {
  const clean = path.replace(/^\/+/, '');
  const prefix = lang === 'fr' ? 'fr/' : '';
  const full = `${prefix}${clean}`;
  return `${BASE}/${full}`.replace(/\/{2,}/g, '/');
}

/** Static asset path (files in /public). */
export function asset(path: string): string {
  return `${BASE}/${path.replace(/^\/+/, '')}`;
}

export const t = <T,>(v: L10n<T>, lang: Lang): T => v[lang];

export const ui = {
  role: { en: 'Simulation · Vision · Scientific ML', fr: 'Simulation · Vision · ML scientifique' },
  nav: {
    home: { en: 'Home', fr: 'Accueil' },
    research: { en: 'Overview', fr: 'Vue d’ensemble' },
    projects: { en: 'Projects', fr: 'Projets' },
    about: { en: 'About', fr: 'Profil' },
    cv: { en: 'CV (PDF)', fr: 'CV (PDF)' },
    menu: { en: 'Menu', fr: 'Menu' },
    skip: { en: 'Skip to content', fr: 'Aller au contenu' },
  },
  footer: {
    built: {
      en: 'Built with Astro, three.js and hand-written GLSL. No tracking, no cookies.',
      fr: 'Construit avec Astro, three.js et des shaders GLSL écrits à la main. Aucun traceur, aucun cookie.',
    },
    credits: {
      en: 'Earth imagery: NASA Blue Marble Next Generation and Black Marble 2016 (public domain); cloud layer from Solar System Scope (CC BY 4.0). Stars: Yale Bright Star Catalogue, 5th ed. Photographs: personal. Figures and videos: from the linked repositories.',
      fr: 'Imagerie terrestre : NASA Blue Marble Next Generation et Black Marble 2016 (domaine public) ; couche nuageuse de Solar System Scope (CC BY 4.0). Étoiles : Yale Bright Star Catalogue, 5e éd. Photographies : personnelles. Figures et vidéos : issues des dépôts cités.',
    },
  },
  common: {
    repo: { en: 'Repository', fr: 'Dépôt' },
    demo: { en: 'Live demo', fr: 'Démo en ligne' },
    page: { en: 'Project page', fr: 'Page du projet' },
    caseStudy: { en: 'Case study', fr: 'Étude de cas' },
    readCase: { en: 'Read the case study', fr: 'Lire l’étude de cas' },
    individual: { en: 'Individual', fr: 'Individuel' },
    team: { en: 'Team', fr: 'Équipe' },
    private: { en: 'Code not public', fr: 'Code non public' },
    back: { en: 'Back to the overview', fr: 'Retour à la vue d’ensemble' },
    illustrative: { en: 'Illustrative browser simulation', fr: 'Simulation illustrative (navigateur)' },
    research: { en: 'Research output', fr: 'Résultat de recherche' },
    clean: { en: 'Clean', fr: 'Original' },
    degraded: { en: 'Degraded', fr: 'Dégradé' },
    play: { en: 'Pause', fr: 'Pause' },
  },
};

export const altLang = (lang: Lang): Lang => (lang === 'en' ? 'fr' : 'en');
