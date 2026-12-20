import type { L10n } from '../i18n';

/** Disciplines a project contributes evidence to; a project usually belongs to several. */
export type Discipline = 'simulation' | 'sciml' | 'vision' | 'atmosphere' | 'spatial' | 'quantum' | 'systems' | 'edge';

export const disciplines: Record<Discipline, L10n> = {
  simulation: { en: 'Scientific computing & simulation', fr: 'Calcul scientifique & simulation' },
  sciml: { en: 'Deep learning & scientific ML', fr: 'Apprentissage profond & ML scientifique' },
  vision: { en: 'Computer vision & imaging', fr: 'Vision par ordinateur & imagerie' },
  atmosphere: { en: 'Atmospheric & aerial imaging', fr: 'Imagerie atmosphérique & aérienne' },
  spatial: { en: 'AR & spatial computing', fr: 'RA & informatique spatiale' },
  quantum: { en: 'Quantum computing (simulated)', fr: 'Calcul quantique (simulé)' },
  systems: { en: 'Software & distributed systems', fr: 'Logiciel & systèmes distribués' },
  edge: { en: 'Edge AI & performance', fr: 'IA embarquée & performance' },
};
export const disciplineOrder: Discipline[] = ['simulation', 'sciml', 'vision', 'atmosphere', 'spatial', 'systems', 'edge', 'quantum'];

/** completed: finished and documented · ongoing: active work · prototype: working but partial, scaffold or untested in real conditions */
export type Status = 'completed' | 'ongoing' | 'prototype';
export const statusLabel: Record<Status, L10n> = {
  completed: { en: 'Completed', fr: 'Terminé' },
  ongoing: { en: 'In progress', fr: 'En cours' },
  prototype: { en: 'Prototype', fr: 'Prototype' },
};

export interface Link { label: L10n; url: string; kind: 'repo' | 'demo' | 'page' | 'paper' }

export interface Project {
  slug: string;
  title: L10n;
  short: L10n;            // one-line description
  year: string;
  disciplines: Discipline[];
  state: Status;
  context: L10n;          // internship / course / personal…
  team?: 'individual' | 'team';
  teamNote?: L10n;
  status?: L10n;          // free-text status detail
  award?: L10n;
  tech: string[];
  links: Link[];
  featured?: boolean;     // has a dedicated case-study page
  thumb?: string;         // public path
  publicCode: boolean;
}

const gh = (r: string) => `https://github.com/bilelkhlif/${r}`;

export const projects: Project[] = [
  {
    slug: 'blur-uav',
    featured: true,
    title: { en: 'Blur UAV — physics-based degradation benchmark for aerial surveillance', fr: 'Blur UAV — banc de dégradations physiques pour la surveillance aérienne' },
    short: {
      en: 'Turns clean drone video into paired clean/degraded datasets with four physically parameterised channels: sand & dust, atmospheric turbulence, rain and motion blur.',
      fr: 'Transforme une vidéo de drone propre en paires propre/dégradée selon quatre canaux paramétrés physiquement : sable et poussière, turbulence atmosphérique, pluie et flou de bougé.',
    },
    year: '2026',
    disciplines: ['atmosphere', 'simulation', 'vision', 'sciml'], state: 'completed',
    context: { en: 'Research internship · REDX Technologies & AtharX', fr: 'Stage de recherche · REDX Technologies & AtharX' },
    team: 'individual',
    teamNote: {
      en: 'Designed and built by me during a supervised internship; the full pipeline is private to AtharX. Two modules are public.',
      fr: 'Conçu et développé par moi pendant un stage encadré ; le pipeline complet est privé (AtharX). Deux modules sont publics.',
    },
    tech: ['Python', 'PyTorch', 'OpenCV', 'NumPy/SciPy', 'MiDaS', 'P2S', 'Streamlit'],
    links: [
      { label: { en: 'Project page', fr: 'Page du projet' }, url: 'https://bilelkhlif.github.io/sim-AthraX/', kind: 'page' },
      { label: { en: 'Sand & dust module', fr: 'Module sable & poussière' }, url: gh('SandStorm_generation-AthraX'), kind: 'repo' },
      { label: { en: 'Turbulence module', fr: 'Module turbulence' }, url: gh('turbulence_generation-AthraX'), kind: 'repo' },
    ],
    thumb: 'media/blur-uav/sand-degraded.webp',
    publicCode: true,
  },
  {
    slug: 'greenbench',
    featured: true,
    title: { en: 'GreenBench — same result, not the same energy', fr: 'GreenBench — même résultat, pas la même énergie' },
    short: {
      en: 'A measurement protocol and tool that compares the energy of equivalent data-processing implementations from hardware counters, with validated outputs, bootstrap confidence intervals and effect sizes.',
      fr: 'Un protocole et un outil qui comparent l’énergie d’implémentations équivalentes à partir des compteurs matériels, avec validation des résultats, intervalles de confiance bootstrap et tailles d’effet.',
    },
    year: '2026–27',
    disciplines: ['edge', 'systems'], state: 'ongoing',
    context: { en: 'Tutored project · SUP’COM, with AIVRA / GET Wireless', fr: 'Projet tutoré · SUP’COM, avec AIVRA / GET Wireless' },
    team: 'team',
    teamNote: { en: 'Two-person team: Omar Bajar and Bilel Khlif.', fr: 'Binôme : Omar Bajar et Bilel Khlif.' },
    status: { en: 'Pilot campaign done (week 7 of 12)', fr: 'Campagne pilote réalisée (semaine 7 sur 12)' },
    tech: ['Python', 'RAPL / Windows EMI', 'NumPy', 'Apache Arrow', 'Bootstrap CI', 'Cliff’s δ'],
    links: [
      { label: { en: 'Live dashboard', fr: 'Tableau de bord' }, url: 'https://bilelkhlif.github.io/greenbench/', kind: 'demo' },
      { label: { en: 'Repository', fr: 'Dépôt' }, url: gh('greenbench'), kind: 'repo' },
    ],
    thumb: 'media/projects/overview.webp',
    publicCode: true,
  },
  {
    slug: 'cfd-lstm',
    featured: true,
    title: { en: 'Navier–Stokes from scratch, then an LSTM surrogate', fr: 'Navier–Stokes from scratch, puis un substitut LSTM' },
    short: {
      en: 'A finite-difference projection-method solver for the lid-driven cavity, and an LSTM that forecasts the flow’s kinetic energy at a viscosity it never saw.',
      fr: 'Un solveur différences finies (méthode de projection) pour la cavité entraînée, et un LSTM qui prévoit l’énergie cinétique à une viscosité jamais vue.',
    },
    year: '2026',
    disciplines: ['simulation', 'sciml'], state: 'completed',
    context: { en: 'Independent project', fr: 'Projet personnel' },
    team: 'individual',
    tech: ['Python', 'NumPy', 'PyTorch', 'Projection method', 'LSTM'],
    links: [{ label: { en: 'Repository', fr: 'Dépôt' }, url: gh('cfd-uav-aerodynamics'), kind: 'repo' }],
    thumb: 'media/projects/cavity_flow.webp',
    publicCode: true,
  },
  {
    slug: 'thermal-surrogate',
    featured: true,
    title: { en: 'Heat through a layered wall, and a neural surrogate', fr: 'La chaleur à travers une paroi multicouche, et un substitut neuronal' },
    short: {
      en: 'An explicit finite-volume solver for transient conduction through a four-layer wall, and a small MLP that replaces a two-second solve with a sub-millisecond prediction.',
      fr: 'Un solveur volumes finis explicite pour la conduction transitoire dans une paroi à quatre couches, et un petit MLP qui remplace deux secondes de calcul par une prédiction en moins d’une milliseconde.',
    },
    year: '2026',
    disciplines: ['simulation', 'sciml'], state: 'completed',
    context: { en: 'Independent project', fr: 'Projet personnel' },
    team: 'individual',
    tech: ['Python', 'NumPy', 'PyTorch', 'Finite volumes', 'MLP'],
    links: [{ label: { en: 'Repository', fr: 'Dépôt' }, url: gh('building-thermal-modeling'), kind: 'repo' }],
    thumb: 'media/projects/wall_thermal_response.webp',
    publicCode: true,
  },
  {
    slug: 'visual-odometry',
    featured: true,
    title: { en: 'Monocular visual odometry and two-view triangulation', fr: 'Odométrie visuelle monoculaire et triangulation à deux vues' },
    short: {
      en: 'ORB features, RANSAC homographies and cheirality-checked pose recovery on a seeded synthetic sequence with exact ground truth.',
      fr: 'Points ORB, homographies RANSAC et récupération de pose avec test de chiralité, sur une séquence synthétique à vérité terrain exacte.',
    },
    year: '2026',
    disciplines: ['vision', 'spatial'], state: 'completed',
    context: { en: 'Independent project', fr: 'Projet personnel' },
    team: 'individual',
    tech: ['Python', 'OpenCV', 'ORB', 'RANSAC', 'Homography'],
    links: [{ label: { en: 'Repository', fr: 'Dépôt' }, url: gh('slam-visual-odometry'), kind: 'repo' }],
    thumb: 'media/projects/vo_trajectory.webp',
    publicCode: true,
  },
  {
    slug: 'football-ar',
    featured: true,
    title: { en: 'Football Simulator — AR tactical board and AI match visualiser', fr: 'Football Simulator — tableau tactique en RA et visualiseur de match par IA' },
    short: {
      en: 'A link-launched web app that anchors a 3-D pitch on a real table (WebXR), rendered with WebGPU, plus a visualiser that syncs match video with detected and tracked players on the pitch.',
      fr: 'Une application web, ouverte depuis un lien, qui pose un terrain 3D sur une vraie table (WebXR), rendu en WebGPU, et un visualiseur qui synchronise la vidéo d’un match avec les joueurs détectés et suivis.',
    },
    year: '2026–27',
    disciplines: ['spatial', 'vision', 'systems'], state: 'ongoing',
    context: { en: 'Course project · Extended Reality module, SUP’COM', fr: 'Projet de cours · module Réalité Étendue, SUP’COM' },
    team: 'team',
    teamNote: {
      en: 'Team of three (with Iyed Rachdi and Ghassen Dalleji). I set the scope and requirements, steered the sprints and reviewed most merges; implementation was largely AI-assisted, as declared in the repository.',
      fr: 'Équipe de trois (avec Iyed Rachdi et Ghassen Dalleji). J’ai fixé le périmètre et les exigences, piloté les sprints et relu la plupart des fusions ; l’implémentation est largement assistée par IA, comme déclaré dans le dépôt.',
    },
    tech: ['WebXR', 'WebGPU', 'three.js', 'PWA', 'ByteTrack', 'SigLIP', 'OpenCV homography'],
    links: [
      { label: { en: 'Live app', fr: 'Application en ligne' }, url: 'https://bilelkhlif.github.io/footballsimulator/', kind: 'demo' },
      { label: { en: 'Repository', fr: 'Dépôt' }, url: gh('footballsimulator'), kind: 'repo' },
    ],
    thumb: 'media/projects/football-banner.webp',
    publicCode: true,
  },
  // ---------------- Archive ----------------
  {
    slug: 'sand-dust-module',
    title: { en: 'Sand & dust video degradation (Blur UAV module)', fr: 'Dégradation sable & poussière (module de Blur UAV)' },
    short: {
      en: 'Kolmogorov log-normal density field, ray-marched Beer–Lambert extinction, depth-dependent Mie blur and multiple-scattering glow, with float32 ground-truth maps.',
      fr: 'Champ de densité log-normal de Kolmogorov, extinction de Beer–Lambert par lancer de rayons, flou de Mie dépendant de la profondeur et halo de diffusion multiple, avec cartes de vérité terrain float32.',
    },
    year: '2026', disciplines: ['atmosphere', 'simulation', 'vision'], state: 'completed', team: 'individual',
    context: { en: 'Public module of the internship work', fr: 'Module public du travail de stage' },
    tech: ['Python', 'PyTorch', 'MiDaS', 'Streamlit'],
    links: [{ label: { en: 'Repository', fr: 'Dépôt' }, url: gh('SandStorm_generation-AthraX'), kind: 'repo' }],
    publicCode: true,
  },
  {
    slug: 'turbulence-module',
    title: { en: 'Atmospheric turbulence video generation (Blur UAV module)', fr: 'Génération de turbulence atmosphérique (module de Blur UAV)' },
    short: {
      en: 'Wraps the P2S phase-to-space simulator (Mao et al., ICCV 2021) into a batch pipeline: seeded strength bands over D/r₀, path length and tilt, plus max–min diversity selection of source clips.',
      fr: 'Intègre le simulateur P2S (Mao et al., ICCV 2021) dans un pipeline par lots : bandes d’intensité tirées sur D/r₀, longueur de trajet et tilt, et sélection des clips par diversité max–min.',
    },
    year: '2026', disciplines: ['atmosphere', 'vision'], state: 'completed', team: 'individual',
    context: { en: 'Public module of the internship work', fr: 'Module public du travail de stage' },
    tech: ['Python', 'PyTorch', 'P2S', 'rclone', 'Streamlit'],
    links: [{ label: { en: 'Repository', fr: 'Dépôt' }, url: gh('turbulence_generation-AthraX'), kind: 'repo' }],
    publicCode: true,
  },
  {
    slug: 'quantum-edge',
    title: { en: 'Quantum (Hadamard) vs classical edge detection', fr: 'Détection de contours quantique (Hadamard) vs classique' },
    short: {
      en: 'QHED simulated with Qiskit’s statevector simulator; a second, shifted pass fixes the skipped pixel pairs, raising agreement with Sobel from 12.5 to 19.8 dB PSNR (corr. 0.96) on a 32×32 image.',
      fr: 'QHED simulé avec le simulateur statevector de Qiskit ; une seconde passe décalée corrige les paires de pixels oubliées, faisant passer l’accord avec Sobel de 12,5 à 19,8 dB de PSNR (corr. 0,96) sur une image 32×32.',
    },
    year: '2026', disciplines: ['quantum', 'vision'], state: 'completed', team: 'individual',
    context: { en: 'Independent project · simulation only', fr: 'Projet personnel · simulation uniquement' },
    tech: ['Qiskit', 'Python', 'OpenCV'],
    links: [{ label: { en: 'Repository', fr: 'Dépôt' }, url: gh('quantum-edge-detection'), kind: 'repo' }],
    thumb: 'media/projects/quantum_vs_classical.webp',
    publicCode: true,
  },
  {
    slug: 'ros2-perception',
    title: { en: 'ROS 2 edge-perception node', fr: 'Nœud de perception ROS 2' },
    short: {
      en: 'Sobel-based perception node (topics, QoS, parameters, launch file). The README reports a Docker build with a synthetic-frame round-trip test; not tested with a real camera or vehicle.',
      fr: 'Nœud de perception à base de Sobel (topics, QoS, paramètres, launch). Le README rapporte une compilation Docker et un test aller-retour sur image synthétique ; non testé sur caméra ni véhicule réels.',
    },
    year: '2026', disciplines: ['edge', 'vision', 'systems'], state: 'prototype', team: 'individual',
    context: { en: 'Independent project · scaffold', fr: 'Projet personnel · prototype' },
    tech: ['ROS 2 Humble', 'rclpy', 'cv_bridge', 'Docker'],
    links: [{ label: { en: 'Repository', fr: 'Dépôt' }, url: gh('ros2-uav-perception'), kind: 'repo' }],
    publicCode: true,
  },
  {
    slug: 'vae-hungarian',
    title: { en: 'Small VAE and optimal UAV-to-site assignment', fr: 'Petit VAE et affectation optimale drones–sites' },
    short: {
      en: 'A convolutional VAE on a seeded synthetic shape dataset, and a Hungarian-vs-greedy assignment study (10 UAVs, 10 sites: 222.5 vs 317.4 total distance).',
      fr: 'Un VAE convolutionnel sur un jeu de formes synthétiques, et une comparaison Hongrois/glouton (10 drones, 10 sites : 222,5 contre 317,4 de distance totale).',
    },
    year: '2026', disciplines: ['sciml'], state: 'prototype', team: 'individual',
    context: { en: 'Independent project · learning demo', fr: 'Projet personnel · démonstrateur' },
    tech: ['PyTorch', 'SciPy'],
    links: [{ label: { en: 'Repository', fr: 'Dépôt' }, url: gh('generative-models-optimization'), kind: 'repo' }],
    thumb: 'media/projects/assignment_comparison.webp',
    publicCode: true,
  },
  {
    slug: 'casty',
    title: { en: 'Casty — Android screen mirroring over DLNA/HLS', fr: 'Casty — recopie d’écran Android via DLNA/HLS' },
    short: {
      en: 'Experimental Android-first mirroring: MediaProjection capture, hardware AVC + AAC encoding, local MPEG-TS HLS segments and SSDP discovery. Not yet tested on a physical receiver.',
      fr: 'Recopie expérimentale, Android d’abord : capture MediaProjection, encodage matériel AVC + AAC, segments HLS MPEG-TS locaux et découverte SSDP. Pas encore testé sur un récepteur physique.',
    },
    year: '2026', disciplines: ['systems'], state: 'prototype', team: 'individual',
    context: { en: 'Independent project · experimental', fr: 'Projet personnel · expérimental' },
    tech: ['Java', 'Android', 'HLS', 'UPnP/DLNA'],
    links: [{ label: { en: 'Repository', fr: 'Dépôt' }, url: gh('Casty'), kind: 'repo' }],
    publicCode: true,
  },
  {
    slug: 'olivesoft',
    title: { en: 'RFP intelligence system (CSTAM 3.0 challenge)', fr: 'Système de veille d’appels d’offres (défi CSTAM 3.0)' },
    short: {
      en: 'Architecture and early components for tender detection, RAG retrieval over internal archives and agentic prospect research, mentored by OliveSoft engineers. Early-stage repositories.',
      fr: 'Architecture et premiers composants : détection d’appels d’offres, recherche RAG dans les archives internes et recherche de prospects par agents, avec le mentorat d’ingénieurs d’OliveSoft. Dépôts à un stade précoce.',
    },
    year: '2026', disciplines: ['systems', 'sciml'], state: 'prototype',
    context: { en: 'Industry challenge', fr: 'Défi industriel' },
    tech: ['Python', 'RAG', 'n8n'],
    links: [{ label: { en: 'Hub repository', fr: 'Dépôt principal' }, url: gh('olivesoft-rfp-intelligence'), kind: 'repo' }],
    publicCode: true,
  },
  {
    slug: 'pdf-to-video',
    title: { en: 'PDF-to-Video — narrated video summaries of documents', fr: 'PDF-to-Video — résumés vidéo narrés de documents' },
    short: {
      en: 'Extracts text and figures from a PDF (PyMuPDF), writes a narration script with a language model, synthesises the voice (Edge TTS) and composes the video (MoviePy / FFmpeg) behind a FastAPI job API.',
      fr: 'Extrait le texte et les figures d’un PDF (PyMuPDF), rédige un script de narration avec un modèle de langage, synthétise la voix (Edge TTS) et compose la vidéo (MoviePy / FFmpeg) derrière une API de tâches FastAPI.',
    },
    year: '2025–26', disciplines: ['systems', 'sciml'], state: 'ongoing',
    context: { en: 'Personal project', fr: 'Projet personnel' },
    tech: ['Python', 'FastAPI', 'PyMuPDF', 'LLM APIs', 'Edge TTS', 'MoviePy / FFmpeg'],
    links: [{ label: { en: 'Repository', fr: 'Dépôt' }, url: gh('gvid1.0'), kind: 'repo' }],
    publicCode: true,
  },
  {
    slug: 'biohub',
    title: { en: 'BioHub — retrieval-augmented semantic document search', fr: 'BioHub — recherche documentaire sémantique augmentée' },
    short: {
      en: 'Ingestion (scraping, PDF parsing, embeddings), Qdrant indexing with cosine similarity and HNSW, and contextual answer generation.',
      fr: 'Ingestion (scraping, analyse de PDF, embeddings), indexation Qdrant (similarité cosinus, HNSW) et génération de réponses contextualisées.',
    },
    year: '2025–26', disciplines: ['systems', 'sciml'], state: 'completed',
    context: { en: 'Personal project · retrieval system', fr: 'Projet personnel · système de recherche documentaire' },
    status: { en: 'No retrieval-quality evaluation is published; code not public.', fr: 'Aucune évaluation de la qualité de recherche n’est publiée ; code non public.' },
    tech: ['Qdrant', 'Sentence Transformers', 'Python'],
    links: [],
    publicCode: false,
  },
  {
    slug: 'trading-platform',
    title: { en: 'Secure algorithmic trading platform', fr: 'Plateforme de trading algorithmique sécurisée' },
    short: {
      en: 'Microservices for real-time market data with a Kafka streaming pipeline, anomaly detection (Isolation Forest, HMM) and containerised deployment. Co-developed; in progress.',
      fr: 'Microservices pour flux de marché en temps réel avec pipeline Kafka, détection d’anomalies (Isolation Forest, HMM) et déploiement conteneurisé. Co-développé ; en cours.',
    },
    year: '2026', disciplines: ['systems', 'sciml'], state: 'ongoing', team: 'team',
    context: { en: 'Team project · distributed system', fr: 'Projet d’équipe · système distribué' },
    tech: ['Kafka', 'Docker', 'Isolation Forest', 'HMM'],
    links: [],
    publicCode: false,
  },
  {
    slug: 'sima',
    title: { en: 'SIMA — Smart ICU Monitoring Assistant', fr: 'SIMA — assistant de surveillance en réanimation' },
    short: {
      en: '2nd place, Tech4Health (IEEE ENET’Com), 2025. Edge-AI monitoring: OCR of vital signs from monitors, anomaly detection, an ESP32-CAM / Raspberry Pi video pipeline and a real-time dashboard.',
      fr: '2e place, Tech4Health (IEEE ENET’Com), 2025. Surveillance par IA embarquée : OCR des constantes sur les moniteurs, détection d’anomalies, pipeline vidéo ESP32-CAM / Raspberry Pi et tableau de bord temps réel.',
    },
    year: '2025', disciplines: ['edge', 'vision'], state: 'completed',
    award: { en: '2nd place · Tech4Health, IEEE ENET’Com', fr: '2e place · Tech4Health, IEEE ENET’Com' },
    context: { en: 'Competition', fr: 'Compétition' },
    tech: ['ESP32-CAM', 'Raspberry Pi', 'OCR', 'Edge AI'],
    links: [],
    publicCode: false,
  },
  {
    slug: 'ieee-cass',
    title: { en: 'AI/IoT optimisation of solar and wind energy', fr: 'Optimisation IA/IoT de l’énergie solaire et éolienne' },
    short: {
      en: '2nd place, IEEE CASS & CRFID Challenge, 2025. Intelligent tracking, fault detection, wind-turbine yaw control and real-time mobile monitoring.',
      fr: '2e place, IEEE CASS & CRFID Challenge, 2025. Suivi intelligent, détection de défauts, contrôle de lacet d’éolienne et supervision mobile en temps réel.',
    },
    year: '2025', disciplines: ['edge'], state: 'completed',
    award: { en: '2nd place · IEEE CASS & CRFID Challenge', fr: '2e place · IEEE CASS & CRFID Challenge' },
    context: { en: 'Competition', fr: 'Compétition' },
    tech: ['IoT', 'Embedded', 'Mobile'],
    links: [],
    publicCode: false,
  },
];

export const featured = projects.filter((p) => p.featured);
export const archive = projects.filter((p) => !p.featured);
export const bySlug = (s: string) => projects.find((p) => p.slug === s)!;
