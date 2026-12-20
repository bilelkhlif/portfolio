import type { L10n } from '../i18n';

export interface Media { kind: 'img' | 'compare' | 'chart'; src?: string; clip?: string; chart?: 'storage' | 'textsearch' | 'joins' | 'lstm'; alt?: L10n; caption?: L10n; white?: boolean; w?: number; h?: number }
export interface Case {
  slug: string;
  lede: L10n;
  problem: L10n;
  why: L10n;
  contribution: L10n<string[]>;
  method: L10n<string[]>;
  implementation: L10n<string[]>;
  results: L10n<string[]>;
  limitations: L10n<string[]>;
  learned: L10n<string[]>;
  media: Media[];
  stack: string[];
  period: L10n;
}

export const cases: Case[] = [
  {
    slug: 'blur-uav',
    period: { en: 'June – August 2026', fr: 'juin – août 2026' },
    lede: {
      en: 'A modular framework that turns clean UAV video into paired clean/degraded datasets, each degradation channel a rendering model with documented physical parameters.',
      fr: 'Un framework modulaire qui transforme une vidéo de drone propre en paires propre/dégradée, chaque canal de dégradation étant un modèle de rendu aux paramètres physiques documentés.',
    },
    problem: {
      en: 'Vehicle-detection and image-restoration models for aerial surveillance are trained mostly on clear-weather footage. In operation they meet dust, heat shimmer, rain and camera motion — conditions for which paired training data (the same scene, clean and degraded) essentially does not exist.',
      fr: 'Les modèles de détection de véhicules et de restauration d’images pour la surveillance aérienne sont surtout entraînés sur des vols par beau temps. En opération, ils rencontrent poussière, turbulence, pluie et bougé — des conditions pour lesquelles il n’existe pratiquement pas de données appariées (même scène, propre et dégradée).',
    },
    why: {
      en: 'Synthetic degradation is only useful if it is physically credible and controllable: a filter that “looks like fog” teaches a model the filter, not the atmosphere. Rendering from physical models with seeded, logged parameters gives reproducible datasets and ground-truth maps that a benchmark can rely on.',
      fr: 'Une dégradation synthétique n’est utile que si elle est physiquement crédible et contrôlable : un filtre qui « ressemble à du brouillard » apprend le filtre au modèle, pas l’atmosphère. Rendre à partir de modèles physiques, avec des paramètres tirés et journalisés, donne des jeux de données reproductibles et des cartes de vérité terrain fiables pour un benchmark.',
    },
    contribution: {
      en: ['Designed the framework that turns clean UAV video into paired degraded/clean datasets.', 'Built the four generators: sand/dust, atmospheric turbulence, rain and motion blur.', 'Set up reproducible generation: seeded batches, metadata-linked outputs and source-level train/test splits.', 'Defined an evaluation protocol combining PSNR/SSIM with the recall of off-the-shelf detectors.'],
      fr: ['Conception du framework qui transforme une vidéo propre en paires dégradée/propre.', 'Réalisation des quatre générateurs : sable/poussière, turbulence atmosphérique, pluie et bougé.', 'Génération reproductible : lots à graine fixée, sorties liées à leurs métadonnées, découpage train/test par source.', 'Définition d’un protocole d’évaluation combinant PSNR/SSIM et rappel de détecteurs standards.'],
    },
    method: {
      en: [
        '<b>Sand & dust.</b> A log-normal density field ρ = exp(ρ<sub>G</sub> − σ²/2), with ρ<sub>G</sub> shaped by a k<sup>−11/6</sup> spectrum; extinction β = β₀ρ/⟨ρ⟩ integrated per pixel over 64 ray-marching steps along MiDaS depth; Beer–Lambert transmission t = e<sup>−τ</sup>; Henyey–Greenstein forward-scattering blur with σ<sub>PSF</sub> = σ₀τ<sup>0.6</sup> via a Gaussian scale-space pyramid; multiple-scattering glow; temporal coherence by curl-noise advection. GPU path in PyTorch.',
        '<b>Turbulence.</b> The P2S phase-to-space simulator (Mao et al., ICCV 2021) driven by sampled D/r₀, path length L and tilt scale in five strength bands; three variants per clip; greedy max–min (Gonzalez) selection of diverse VisDrone clips over six annotation features.',
        '<b>Rain.</b> Marshall–Palmer drop-size sampling driving streaks, surface wetness and haze, with an optional learned refinement over the physical render.',
        '<b>Motion blur.</b> Ego-motion integrated across the shutter as a homography path; independently moving objects isolated through the residual of a RANSAC-fitted optical-flow model.',
      ],
      fr: [
        '<b>Sable & poussière.</b> Champ de densité log-normal ρ = exp(ρ<sub>G</sub> − σ²/2), ρ<sub>G</sub> façonné par un spectre en k<sup>−11/6</sup> ; extinction β = β₀ρ/⟨ρ⟩ intégrée par pixel sur 64 pas le long de la profondeur MiDaS ; transmission de Beer–Lambert t = e<sup>−τ</sup> ; flou de diffusion avant Henyey–Greenstein avec σ<sub>PSF</sub> = σ₀τ<sup>0,6</sup> par pyramide gaussienne ; halo de diffusion multiple ; cohérence temporelle par advection curl-noise. Chemin GPU en PyTorch.',
        '<b>Turbulence.</b> Le simulateur phase-to-space P2S (Mao et al., ICCV 2021) piloté par D/r₀, longueur de trajet L et échelle de tilt tirés dans cinq bandes d’intensité ; trois variantes par clip ; sélection max–min (Gonzalez) de clips VisDrone diversifiés sur six caractéristiques d’annotation.',
        '<b>Pluie.</b> Tirage des tailles de gouttes selon Marshall–Palmer pour les traînées, l’humidité de surface et le voile, avec un raffinement appris optionnel.',
        '<b>Bougé.</b> Mouvement propre intégré sur l’obturation comme un chemin d’homographies ; objets mobiles isolés par le résidu d’un flot optique ajusté par RANSAC.',
      ],
    },
    implementation: {
      en: ['A modular Python framework: one generator per degradation channel, run in seeded batches; every output clip is written with the metadata needed to regenerate it.', 'Dust channel vectorised in PyTorch with a GPU path; depth from MiDaS (DPT-Hybrid); depth-dependent blur through a Gaussian scale-space pyramid.', 'Turbulence: P2S wrapped for batch use with third-party pretrained weights; diverse source clips chosen from VisDrone by greedy max–min selection.', 'Evaluation protocol: PSNR/SSIM against the clean source, plus the recall of off-the-shelf detectors on degraded versus clean frames. Streamlit front ends and rclone for moving data.'],
      fr: ['Un framework Python modulaire : un générateur par canal de dégradation, exécuté par lots à graine fixée ; chaque clip produit est écrit avec les métadonnées nécessaires pour le régénérer.', 'Canal poussière vectorisé en PyTorch avec un chemin GPU ; profondeur MiDaS (DPT-Hybrid) ; flou dépendant de la profondeur par pyramide gaussienne.', 'Turbulence : P2S encapsulé pour le traitement par lots avec des poids pré-entraînés tiers ; clips sources diversifiés choisis dans VisDrone par sélection max–min.', 'Protocole d’évaluation : PSNR/SSIM face à la source propre, et rappel de détecteurs standards sur images dégradées contre propres. Interfaces Streamlit et rclone pour les transferts de données.'],
    },
    results: {
      en: ['Ten paired clean/degraded demonstration clips across the four channels (shown on this site, from the project page).', 'Float32 ground-truth maps (optical depth, transmission, extinction) exported with every dust frame.', 'Per-clip metadata recording every physical parameter, so any degraded clip can be regenerated exactly.', 'A public project page and two public modules (sand/dust, turbulence).'],
      fr: ['Dix clips de démonstration appariés propre/dégradé sur les quatre canaux (montrés ici, issus de la page du projet).', 'Cartes de vérité terrain float32 (épaisseur optique, transmission, extinction) exportées avec chaque image poussière.', 'Métadonnées par clip consignant chaque paramètre physique : tout clip dégradé peut être régénéré à l’identique.', 'Une page de projet publique et deux modules publics (sable/poussière, turbulence).'],
    },
    limitations: {
      en: ['Depth comes from a monocular network (MiDaS DPT-Hybrid), scaled heuristically — not a range sensor.', 'In the dust model the depth modulation 1 + 0.3 sin(2πf) averages to one along each ray, so the density behaves as a 2-D map scaled by depth rather than a volumetric field.', 'Turbulence relies on an existing simulator (P2S) and third-party weights; the contribution is the data pipeline around it.', 'The rain and motion-blur generators and the benchmark scores are in the private AtharX pipeline and are not public; no detection scores are quoted here. The public “Rain_generation” repository is an early copy of the dust code.'],
      fr: ['La profondeur provient d’un réseau monoculaire (MiDaS DPT-Hybrid), mise à l’échelle de façon heuristique — pas d’un télémètre.', 'Dans le modèle de poussière, la modulation 1 + 0,3 sin(2πf) a une moyenne unitaire le long de chaque rayon : la densité agit comme une carte 2D pondérée par la profondeur plutôt qu’un champ volumique.', 'La turbulence repose sur un simulateur existant (P2S) et des poids tiers ; la contribution est le pipeline de données.', 'Les générateurs pluie et bougé et les scores du benchmark sont dans le pipeline privé d’AtharX ; aucun score de détection n’est cité ici. Le dépôt public « Rain_generation » est une copie précoce du code poussière.'],
    },
    learned: {
      en: ['A degradation is only as credible as its parameters: logging every sampled value is what lets a benchmark cite a dataset and regenerate it.', 'Re-reading my own dust code later showed that the depth modulation averages out along each ray — check what an integral actually computes, not what it was meant to compute.', 'Building on an existing simulator (P2S) is legitimate when the contribution is stated precisely: here, sampling, selection and the data pipeline, not the turbulence physics.'],
      fr: ['Une dégradation n’est crédible que par ses paramètres : journaliser chaque valeur tirée permet à un benchmark de citer un jeu de données et de le régénérer.', 'En relisant plus tard mon code poussière, j’ai vu que la modulation en profondeur se moyenne le long de chaque rayon — vérifier ce qu’une intégrale calcule vraiment, pas ce qu’elle devait calculer.', 'S’appuyer sur un simulateur existant (P2S) est légitime si la contribution est énoncée précisément : ici, l’échantillonnage, la sélection et le pipeline de données, pas la physique de la turbulence.'],
    },
    media: [
      { kind: 'compare', clip: 'sand', caption: { en: 'Sand & dust: clean (left) vs degraded (right). Drag to compare.', fr: 'Sable & poussière : original (gauche) et dégradé (droite). Glisser pour comparer.' } },
      { kind: 'compare', clip: 'turbulence', caption: { en: 'Atmospheric turbulence (P2S).', fr: 'Turbulence atmosphérique (P2S).' } },
      { kind: 'compare', clip: 'rain-117', caption: { en: 'Rain on VisDrone sequence uav0000117.', fr: 'Pluie sur la séquence VisDrone uav0000117.' } },
      { kind: 'compare', clip: 'motion', caption: { en: 'Ego-motion blur.', fr: 'Flou de mouvement propre.' } },
    ],
    stack: ['Python', 'PyTorch', 'OpenCV', 'NumPy / SciPy', 'MiDaS', 'P2S', 'Streamlit', 'rclone'],
  },
  {
    slug: 'greenbench',
    period: { en: '2026 – 2027 (in progress)', fr: '2026 – 2027 (en cours)' },
    lede: {
      en: 'An energy-measurement protocol and tool that compares equivalent implementations of the same data-processing task, with validated outputs and statistics that say how sure we are.',
      fr: 'Un protocole et un outil de mesure énergétique qui comparent des implémentations équivalentes d’une même tâche, avec des sorties validées et des statistiques qui disent à quel point on peut en être sûr.',
    },
    problem: {
      en: 'Choices such as a file format, an index or a thread count change how much energy a computation uses, but energy is rarely measured — and when it is, single runs and unvalidated outputs make the numbers fragile.',
      fr: 'Le choix d’un format de fichier, d’un index ou d’un nombre de threads change l’énergie consommée par un calcul, mais l’énergie est rarement mesurée — et quand elle l’est, des mesures uniques et des sorties non validées rendent les chiffres fragiles.',
    },
    why: {
      en: 'Recommendations of the form “X cuts energy by N % for a Y % latency cost” are only useful with confidence intervals, effect sizes and a check that every variant computed the same answer. The project is as much about measurement methodology as about the findings.',
      fr: 'Des recommandations du type « X réduit l’énergie de N % pour un surcoût de latence de Y % » ne valent qu’avec des intervalles de confiance, des tailles d’effet et la vérification que chaque variante calcule la même réponse. Le projet porte autant sur la méthodologie de mesure que sur les résultats.',
    },
    contribution: {
      en: ['Co-developed in a two-person team (Omar Bajar and Bilel Khlif): protocol, tool and the pilot campaign.', 'Supervised by Mohamed Ayadi and Nejib Boubaker (Sup’Com) and Soumaya Bouchemi (AIVRA / GET Wireless).'],
      fr: ['Co-développé en binôme (Omar Bajar et Bilel Khlif) : protocole, outil et campagne pilote.', 'Encadré par Mohamed Ayadi et Nejib Boubaker (Sup’Com) et Soumaya Bouchemi (AIVRA / GET Wireless).'],
    },
    method: {
      en: ['Hardware energy counters (Windows Energy Meter Interface; RAPL where available), package and core domains.', 'Primary metric: dynamic energy = package energy minus a measured idle baseline (6.17 W, drift 0.36 W).', '10 measured repetitions after 2 discarded warm-ups, randomised order, one fresh process per run; every output validated against a reference result.', 'Medians with bootstrap 95 % confidence intervals, multiplicity-adjusted p-values and Cliff’s δ; a software power model (TDP-based) compared against the hardware counter.'],
      fr: ['Compteurs d’énergie matériels (Windows Energy Meter Interface ; RAPL si disponible), domaines boîtier et cœurs.', 'Métrique principale : énergie dynamique = énergie du boîtier moins une base au repos mesurée (6,17 W, dérive 0,36 W).', '10 répétitions mesurées après 2 échauffements écartés, ordre aléatoire, un processus neuf par exécution ; chaque sortie validée contre une référence.', 'Médianes avec IC 95 % bootstrap, p-valeurs ajustées pour comparaisons multiples et δ de Cliff ; un modèle logiciel de puissance (fondé sur le TDP) confronté au compteur matériel.'],
    },
    implementation: {
      en: ['A Python harness that starts one fresh process per run in randomised order, reads the energy counters around it and validates the output against a reference result.', 'Datasets and formats through Apache Arrow / Parquet; statistics (bootstrap confidence intervals, multiplicity-adjusted p-values, Cliff’s δ) computed from the raw run logs.', 'Results committed to the repository and published as a read-only dashboard.'],
      fr: ['Un harnais Python qui lance un processus neuf par exécution, dans un ordre aléatoire, lit les compteurs d’énergie autour et valide la sortie contre une référence.', 'Jeux de données et formats via Apache Arrow / Parquet ; statistiques (IC bootstrap, p-valeurs ajustées, δ de Cliff) calculées à partir des journaux bruts.', 'Résultats versionnés dans le dépôt et publiés sous forme de tableau de bord en lecture seule.'],
    },
    results: {
      en: ['290 of 290 measured runs validated against the reference; 0 errors.', 'Parquet + Snappy: −56 % energy vs CSV (95 % CI −46 to −59 %) and 55 % faster; JSON lines costs 3.6× CSV.', 'Inverted index: +91 % for one query, repays its build after about 3 queries, −96 % at 100 queries (2.3 J vs 55.7 J).', 'B+-tree: −81 % at 1,000 queries, repays its build after about 150 queries.', 'Joins: every multi-threaded join used more energy than the single-threaded hash join, even when faster.'],
      fr: ['290 mesures sur 290 validées contre la référence ; 0 erreur.', 'Parquet + Snappy : −56 % d’énergie vs CSV (IC 95 % −46 à −59 %) et 55 % plus rapide ; JSON lines coûte 3,6× CSV.', 'Index inversé : +91 % pour une requête, rentabilisé après environ 3 requêtes, −96 % à 100 requêtes (2,3 J contre 55,7 J).', 'Arbre B+ : −81 % à 1 000 requêtes, rentabilisé après environ 150 requêtes.', 'Jointures : toutes les jointures multi-threads ont consommé plus que la jointure par hachage mono-thread, même plus rapides.'],
    },
    limitations: {
      en: ['A single laptop (AMD Ryzen 7 6800HS, Windows 11): results describe this machine.', 'Median coefficient of variation 24.1 %, and 50 of 290 runs flagged for background load.', 'The software model reverses the hardware verdict on 4 of 45 significant comparisons — estimates are not measurements.', 'Pilot campaign (week 7 of 12): medium datasets only so far.'],
      fr: ['Un seul portable (AMD Ryzen 7 6800HS, Windows 11) : les résultats décrivent cette machine.', 'Coefficient de variation médian de 24,1 %, et 50 exécutions sur 290 signalées pour charge de fond.', 'Le modèle logiciel inverse le verdict matériel sur 4 des 45 comparaisons significatives — une estimation n’est pas une mesure.', 'Campagne pilote (semaine 7 sur 12) : jeux de données moyens uniquement pour l’instant.'],
    },
    learned: {
      en: ['An energy comparison means something only if every variant computed the same answer — hence validation of all 290 runs before any statistics.', 'Variation is part of the result: with a median coefficient of variation of 24.1 %, single runs would have produced confident but unreliable claims.', 'Estimates need checking against measurement: the software power model reversed the hardware verdict on 4 of 45 significant comparisons.'],
      fr: ['Une comparaison énergétique n’a de sens que si chaque variante calcule la même réponse — d’où la validation des 290 exécutions avant toute statistique.', 'La variabilité fait partie du résultat : avec un coefficient de variation médian de 24,1 %, des mesures uniques auraient produit des conclusions sûres d’elles mais fragiles.', 'Une estimation doit être confrontée à la mesure : le modèle logiciel a inversé le verdict matériel sur 4 des 45 comparaisons significatives.'],
    },
    media: [
      { kind: 'chart', chart: 'storage' }, { kind: 'chart', chart: 'textsearch' }, { kind: 'chart', chart: 'joins' },
      { kind: 'img', src: 'media/projects/overview.webp', alt: { en: 'The GreenBench dashboard overview page.', fr: 'La page d’accueil du tableau de bord GreenBench.' }, caption: { en: 'The live dashboard (read-only snapshot of committed results).', fr: 'Le tableau de bord en ligne (instantané en lecture seule des résultats publiés).' }, w: 1400, h: 787 },
    ],
    stack: ['Python', 'NumPy', 'Apache Arrow / Parquet', 'Windows EMI / RAPL', 'Bootstrap CI', 'Cliff’s δ'],
  },
  {
    slug: 'cfd-lstm',
    period: { en: '2026', fr: '2026' },
    lede: {
      en: 'A finite-difference Navier–Stokes solver written from scratch, verified on the standard lid-driven cavity, then used to train an LSTM that forecasts the flow’s kinetic energy at an unseen viscosity.',
      fr: 'Un solveur de Navier–Stokes en différences finies écrit de zéro, vérifié sur la cavité entraînée de référence, puis utilisé pour entraîner un LSTM qui prévoit l’énergie cinétique à une viscosité inédite.',
    },
    problem: {
      en: 'Physical solvers are accurate but slow; learned surrogates are fast but need data from a solver one can trust. The project builds both ends on a small, well-understood case.',
      fr: 'Les solveurs physiques sont précis mais lents ; les substituts appris sont rapides mais exigent des données issues d’un solveur fiable. Le projet construit les deux bouts sur un cas petit et bien compris.',
    },
    why: {
      en: 'The lid-driven cavity is the canonical test for incompressible solvers. Choosing it over an airfoil was deliberate: an airfoil needs meshing or immersed boundaries that a from-scratch grid cannot honestly provide, while the physics — viscous momentum and continuity — is the same.',
      fr: 'La cavité entraînée est le test canonique des solveurs incompressibles. La préférer à un profil d’aile était délibéré : un profil exige un maillage ou des frontières immergées qu’une grille écrite de zéro ne peut pas fournir honnêtement, alors que la physique — quantité de mouvement visqueuse et continuité — est la même.',
    },
    contribution: { en: ['Individual project: solver, data generation, surrogate and evaluation.'], fr: ['Projet individuel : solveur, génération de données, substitut et évaluation.'] },
    method: {
      en: ['2-D incompressible Navier–Stokes on a 41 × 41 grid (domain 2 × 2, lid velocity 1), projection method: explicit momentum update, pressure-Poisson equation solved by 50 relaxation sweeps per step, Δt = 10⁻³, 500 steps.', 'Dataset: kinetic-energy time series at five viscosities; an LSTM forecasts the next 10 steps from the previous 20.', 'Test on a held-out viscosity (ν = 0.1), compared against a persistence baseline.'],
      fr: ['Navier–Stokes incompressible 2D sur une grille 41 × 41 (domaine 2 × 2, vitesse du couvercle 1), méthode de projection : quantité de mouvement explicite, équation de Poisson en pression résolue par 50 relaxations par pas, Δt = 10⁻³, 500 pas.', 'Données : séries d’énergie cinétique à cinq viscosités ; un LSTM prévoit les 10 pas suivants à partir des 20 précédents.', 'Test sur une viscosité tenue à l’écart (ν = 0,1), comparé à une persistance.'],
    },
    implementation: {
      en: ['Vectorised NumPy finite differences on a uniform grid; the pressure-Poisson equation relaxed with 50 sweeps per time step.', 'LSTM in PyTorch with a 20-step input window and a 10-step forecast, evaluated against a persistence baseline on a held-out viscosity; numbers quoted here come from re-running the repository with seed 0.', 'The solver is ported to JavaScript and runs live on this site’s home page, with an adjustable Reynolds number.'],
      fr: ['Différences finies vectorisées en NumPy sur grille uniforme ; équation de Poisson en pression relaxée par 50 itérations par pas de temps.', 'LSTM en PyTorch avec une fenêtre d’entrée de 20 pas et une prévision de 10 pas, évalué face à une persistance sur une viscosité tenue à l’écart ; les chiffres cités proviennent d’une réexécution du dépôt (graine 0).', 'Le solveur est porté en JavaScript et tourne en direct sur la page d’accueil, avec un nombre de Reynolds réglable.'],
    },
    results: {
      en: ['Single primary vortex with the expected recirculation (Re = 20).', 'Re-run of the repository (seed 0): 10-step MAE 2.0 × 10⁻⁵ for the LSTM vs 4.2 × 10⁻⁴ for persistence on the reported window (≈ 21× lower); median ≈ 15× over all windows of the series, better on every window.', 'The solver is also ported to JavaScript and runs live on the home page.'],
      fr: ['Un vortex principal unique avec la recirculation attendue (Re = 20).', 'Réexécution du dépôt (graine 0) : MAE sur 10 pas de 2,0 × 10⁻⁵ pour le LSTM contre 4,2 × 10⁻⁴ pour la persistance sur la fenêtre rapportée (≈ 21× plus faible) ; médiane ≈ 15× sur toutes les fenêtres, meilleur sur chacune.', 'Le solveur est aussi porté en JavaScript et tourne en direct sur la page d’accueil.'],
    },
    limitations: {
      en: ['Low Reynolds number (20), laminar; the flow is still developing after 500 steps (kinetic energy 0.024 → 0.057), so “converged” would be wrong.', 'The surrogate predicts one scalar series, not velocity or pressure fields, and is tested on one viscosity.', 'The repository name mentions UAV aerodynamics, but no aerodynamic configuration is simulated — the README says so explicitly.'],
      fr: ['Faible nombre de Reynolds (20), laminaire ; l’écoulement évolue encore après 500 pas (énergie cinétique 0,024 → 0,057) : parler de convergence serait faux.', 'Le substitut prédit une série scalaire, pas des champs de vitesse ou de pression, et n’est testé que sur une viscosité.', 'Le nom du dépôt évoque l’aérodynamique des drones, mais aucune configuration aérodynamique n’est simulée — le README le dit explicitement.'],
    },
    learned: {
      en: ['The test case should match what the discretisation can honestly represent — the reason for the cavity rather than an airfoil.', 'A surrogate’s error needs a baseline: the LSTM’s error means something only next to persistence (≈ 21× lower on the reported window, median ≈ 15×).', 'Words matter in results: kinetic energy is still rising after 500 steps, so the flow is “developing”, not “converged”.'],
      fr: ['Le cas test doit correspondre à ce que la discrétisation peut représenter honnêtement — d’où la cavité plutôt qu’un profil d’aile.', 'L’erreur d’un substitut a besoin d’une référence : celle du LSTM n’a de sens que face à la persistance (≈ 21× plus faible sur la fenêtre rapportée, médiane ≈ 15×).', 'Les mots comptent dans les résultats : l’énergie cinétique croît encore après 500 pas, l’écoulement est donc « en développement », pas « convergé ».'],
    },
    media: [
      { kind: 'img', src: 'media/projects/cavity_flow.webp', white: true, alt: { en: 'Speed field with streamlines in the lid-driven cavity, and the kinetic-energy history.', fr: 'Champ de vitesse avec lignes de courant dans la cavité entraînée, et historique de l’énergie cinétique.' }, caption: { en: 'Repository figure: speed and streamlines (left), mean kinetic energy over 500 steps (right).', fr: 'Figure du dépôt : vitesse et lignes de courant (gauche), énergie cinétique moyenne sur 500 pas (droite).' }, w: 1400, h: 571 },
      { kind: 'chart', chart: 'lstm' },
    ],
    stack: ['Python', 'NumPy', 'PyTorch', 'Matplotlib'],
  },
  {
    slug: 'thermal-surrogate',
    period: { en: '2026', fr: '2026' },
    lede: {
      en: 'Transient conduction through a four-layer wall, solved with explicit finite volumes, and an MLP surrogate that predicts the wall’s response in a fraction of a millisecond.',
      fr: 'La conduction transitoire dans une paroi à quatre couches, résolue en volumes finis explicites, et un MLP substitut qui prédit la réponse de la paroi en une fraction de milliseconde.',
    },
    problem: {
      en: 'Exploring a design space (insulation thickness × conductivity) with a time-stepping solver costs seconds per design; a surrogate makes it interactive — if its training data are right.',
      fr: 'Explorer un espace de conception (épaisseur × conductivité de l’isolant) avec un solveur temporel coûte des secondes par conception ; un substitut le rend interactif — si ses données d’entraînement sont justes.',
    },
    why: {
      en: 'The same solver-plus-surrogate pattern as the CFD project, applied to a domain with no connection to my other work — a test of whether the method transfers. The README is explicit: no building-science background, no ANSYS/Abaqus.',
      fr: 'Le même schéma solveur + substitut que le projet CFD, appliqué à un domaine sans lien avec mes autres travaux — un test de transférabilité de la méthode. Le README est explicite : aucune formation en physique du bâtiment, ni ANSYS/Abaqus.',
    },
    contribution: { en: ['Individual project: solver, two documented bug fixes (layer-thickness allocation; interior-boundary sign), surrogate.', 'While porting the solver to JavaScript for this site I found and diagnosed a labelling artefact in the surrogate’s data (below).'], fr: ['Projet individuel : solveur, deux corrections de bogues documentées (allocation des couches ; signe à la frontière intérieure), substitut.', 'En portant le solveur en JavaScript pour ce site, j’ai découvert et diagnostiqué un artefact dans les données du substitut (ci-dessous).'] },
    method: {
      en: ['Layers: cladding 2 cm, insulation 10 cm (k = 0.035 W/m·K), concrete 15 cm, gypsum 1.5 cm; nodes allocated proportionally to thickness (2 per cm, 57 nodes).', 'Explicit control-volume update with harmonic-mean face conductivity; convective (Robin) boundaries, h<sub>out</sub> = 25 and h<sub>in</sub> = 8 W/m²K; outdoor 5 ± 8 °C diurnal sine, indoor 21 °C; Δt = 5 s under the Fourier stability limit.', 'Metrics on the last simulated day: transmitted flux amplitude and thermal lag.', 'Surrogate: MLP 2 → 32 → 32 → 2 trained on 32 designs and tested on 6.'],
      fr: ['Couches : parement 2 cm, isolant 10 cm (k = 0,035 W/m·K), béton 15 cm, plâtre 1,5 cm ; nœuds alloués proportionnellement à l’épaisseur (2 par cm, 57 nœuds).', 'Mise à jour explicite en volumes de contrôle, conductivité de face en moyenne harmonique ; conditions convectives (Robin), h<sub>ext</sub> = 25 et h<sub>int</sub> = 8 W/m²K ; extérieur 5 ± 8 °C sinusoïdal, intérieur 21 °C ; Δt = 5 s sous la limite de stabilité de Fourier.', 'Métriques sur le dernier jour simulé : amplitude du flux transmis et déphasage.', 'Substitut : MLP 2 → 32 → 32 → 2 entraîné sur 32 conceptions et testé sur 6.'],
    },
    implementation: {
      en: ['Python solver with nodes allocated in proportion to layer thickness (57 nodes); a JavaScript port runs live on this site, in a Web Worker with a main-thread fallback, and reproduces the Python reference values.', 'PyTorch MLP 2 → 32 → 32 → 2 trained on 32 designs and tested on 6.', 'Timing on the same machine: 2.17 s per solver run versus 0.13 ms per surrogate prediction.'],
      fr: ['Solveur Python avec nœuds alloués proportionnellement à l’épaisseur des couches (57 nœuds) ; un portage JavaScript tourne en direct sur ce site, dans un Web Worker avec repli sur le fil principal, et reproduit les valeurs de référence Python.', 'MLP PyTorch 2 → 32 → 32 → 2 entraîné sur 32 conceptions et testé sur 6.', 'Temps mesurés sur la même machine : 2,17 s par calcul du solveur contre 0,13 ms par prédiction du substitut.'],
    },
    results: {
      en: ['Default wall: 0.4625 W/m² flux amplitude and 7.68 h thermal lag (reproduced in Python and by the JavaScript port).', 'Surrogate test MAE: 0.0147 W/m² (amplitude) and 0.23 h (lag).', 'One solver run takes 2.17 s in Python; one surrogate prediction 0.13 ms.'],
      fr: ['Paroi par défaut : 0,4625 W/m² d’amplitude de flux et 7,68 h de déphasage (reproduits en Python et par le portage JavaScript).', 'MAE de test du substitut : 0,0147 W/m² (amplitude) et 0,23 h (déphasage).', 'Un calcul du solveur prend 2,17 s en Python ; une prédiction du substitut 0,13 ms.'],
    },
    limitations: {
      en: ['<b>Training-data artefact.</b> The surrogate’s dataset uses 3-day simulations. For 20 of 32 training and 3 of 6 test designs the wall has not reached a periodic daily regime, the flux peak falls at the start of the measurement window, and the lag label collapses to exactly 12.0 h. With 4 days the same walls give 7.8–8.2 h. The low lag error partly reflects the network learning this artefact.', 'Fix: longer spin-up with a periodicity check, or a direct periodic-steady-state (harmonic) solve.', '1-D conduction only: no moisture, radiation or thermal bridges.'],
      fr: ['<b>Artefact dans les données.</b> Le jeu d’entraînement utilise des simulations de 3 jours. Pour 20 des 32 conceptions d’entraînement et 3 des 6 de test, la paroi n’atteint pas son régime périodique, le pic de flux tombe au début de la fenêtre de mesure et le déphasage vaut exactement 12,0 h. Sur 4 jours, les mêmes parois donnent 7,8 à 8,2 h. La faible erreur sur le déphasage reflète en partie l’apprentissage de cet artefact.', 'Correction : mise en régime plus longue avec test de périodicité, ou calcul direct du régime périodique établi (harmonique).', 'Conduction 1D uniquement : ni humidité, ni rayonnement, ni ponts thermiques.'],
    },
    learned: {
      en: ['Porting a solver is a test in itself: the port exposed that 3-day runs had not reached a periodic regime for most designs.', 'A low test error can hide a labelling artefact — check the physics of the labels before trusting the metric.', 'Both documented bug fixes (layer-thickness allocation, interior-boundary sign) came from comparing outputs with expected physical behaviour.'],
      fr: ['Porter un solveur est un test en soi : le portage a révélé que des calculs sur 3 jours n’atteignaient pas le régime périodique pour la plupart des conceptions.', 'Une faible erreur de test peut cacher un artefact d’étiquetage — vérifier la physique des étiquettes avant de croire la métrique.', 'Les deux corrections de bogues documentées (allocation des couches, signe à la frontière intérieure) viennent de la comparaison des sorties avec le comportement physique attendu.'],
    },
    media: [
      { kind: 'img', src: 'media/projects/wall_thermal_response.webp', white: true, alt: { en: 'Outdoor temperature and transmitted heat flux over four days, and the final temperature profile through the wall.', fr: 'Température extérieure et flux transmis sur quatre jours, et profil final de température dans la paroi.' }, caption: { en: 'Repository figure: diurnal forcing vs transmitted flux (left); temperature profile through the assembly (right).', fr: 'Figure du dépôt : forçage journalier et flux transmis (gauche) ; profil de température dans la paroi (droite).' }, w: 1400, h: 509 },
      { kind: 'img', src: 'media/projects/ann_surrogate_accuracy.webp', white: true, alt: { en: 'Surrogate predictions versus solver ground truth for amplitude and lag.', fr: 'Prédictions du substitut face à la vérité du solveur pour l’amplitude et le déphasage.' }, caption: { en: 'Repository figure: surrogate vs solver on the test designs. The cluster at 12 h is the artefact described below.', fr: 'Figure du dépôt : substitut face au solveur sur les conceptions de test. Le groupe à 12 h est l’artefact décrit ci-dessous.' }, w: 1400, h: 571 },
    ],
    stack: ['Python', 'NumPy', 'PyTorch', 'JavaScript (port)'],
  },
  {
    slug: 'visual-odometry',
    period: { en: '2026', fr: '2026' },
    lede: {
      en: 'The geometric core of monocular SLAM — feature tracking, pose estimation and triangulation — built from scratch and scored against exact ground truth.',
      fr: 'Le cœur géométrique du SLAM monoculaire — suivi de points, estimation de pose et triangulation — construit de zéro et évalué contre une vérité terrain exacte.',
    },
    problem: {
      en: 'Visual odometry estimates a camera’s motion from its own images. Evaluating it on real footage mixes up many error sources; a synthetic sequence with known motion isolates the geometry.',
      fr: 'L’odométrie visuelle estime le mouvement d’une caméra à partir de ses propres images. L’évaluer sur des vidéos réelles mélange les sources d’erreur ; une séquence synthétique à mouvement connu isole la géométrie.',
    },
    why: {
      en: 'Aerial perception needs camera pose as much as detection: motion blur, stabilisation and mapping all start from it. This project is the foundation a perception node would wrap.',
      fr: 'La perception aérienne a besoin de la pose de la caméra autant que de la détection : bougé, stabilisation et cartographie en partent. Ce projet est la fondation qu’un nœud de perception encapsulerait.',
    },
    contribution: { en: ['Individual project: synthetic scene generator, VO front end, triangulation back end and evaluation; two geometry bugs found and documented.'], fr: ['Projet individuel : générateur de scène synthétique, front end d’odométrie, back end de triangulation et évaluation ; deux bogues géométriques trouvés et documentés.'] },
    method: {
      en: ['Seeded synthetic frames of a textured plane, warped by the homography a moving pinhole camera induces — exact ground truth.', 'ORB features (1,500) with brute-force matching, RANSAC homography, decomposition into (R, t, n) and cheirality filtering of the four candidate solutions.', 'Correct relative-pose composition for the extrinsic convention X<sub>cam</sub> = R X<sub>world</sub> + t: R<sub>rel</sub> = R₂R₁ᵀ, t<sub>rel</sub> = t₂ − R₂R₁ᵀt₁.', 'Triangulation of a synthetic point cloud from two views with 0.5 px Gaussian noise.'],
      fr: ['Images synthétiques à graine fixée d’un plan texturé, déformées par l’homographie induite par une caméra sténopé mobile — vérité terrain exacte.', 'Points ORB (1 500) et appariement exhaustif, homographie RANSAC, décomposition en (R, t, n) et filtrage par chiralité des quatre solutions candidates.', 'Composition correcte de la pose relative pour la convention extrinsèque X<sub>cam</sub> = R X<sub>monde</sub> + t : R<sub>rel</sub> = R₂R₁ᵀ, t<sub>rel</sub> = t₂ − R₂R₁ᵀt₁.', 'Triangulation d’un nuage de points synthétique à partir de deux vues avec un bruit gaussien de 0,5 px.'],
    },
    implementation: {
      en: ['Python and OpenCV; a seeded generator renders a textured plane through the homography a moving pinhole camera induces, so every run has exact ground truth.', 'Front end: 1,500 ORB features, brute-force matching, RANSAC homography, decomposition and cheirality filtering. Back end: two-view triangulation with 0.5 px Gaussian noise.'],
      fr: ['Python et OpenCV ; un générateur à graine fixée rend un plan texturé à travers l’homographie induite par une caméra sténopé mobile, d’où une vérité terrain exacte à chaque exécution.', 'Front end : 1 500 points ORB, appariement exhaustif, homographie RANSAC, décomposition et filtrage par chiralité. Back end : triangulation à deux vues avec bruit gaussien de 0,5 px.'],
    },
    results: {
      en: ['Mean |cosine similarity| between estimated and true translation directions: 0.966 over 11 frames (≈ 470–520 RANSAC inliers per step); the wrong composition formula had given 0.47.', 'Triangulation: 0.29 px mean reprojection error and 4.7 units mean depth error on a scene spanning 300–500 units.'],
      fr: ['|cosinus| moyen entre directions de translation estimées et vraies : 0,966 sur 11 images (≈ 470–520 inliers RANSAC par pas) ; la mauvaise formule de composition donnait 0,47.', 'Triangulation : 0,29 px d’erreur moyenne de reprojection et 4,7 unités d’erreur moyenne en profondeur sur une scène de 300 à 500 unités.'],
    },
    limitations: { en: ['Planar synthetic scene: no real images, no loop closure, no bundle adjustment.', 'Only directions are scored — monocular scale is unobservable without another sensor or known size.'], fr: ['Scène synthétique plane : pas d’images réelles, pas de fermeture de boucle, pas d’ajustement de faisceaux.', 'Seules les directions sont évaluées — l’échelle monoculaire est inobservable sans autre capteur ou taille connue.'] },
    learned: {
      en: ['Frame conventions are where geometry breaks: the wrong relative-pose composition gave a direction score of 0.47 instead of 0.966.', 'Exact ground truth isolates the geometry; real footage adds calibration error, blur and outliers — the natural next step.', 'Monocular scale is unobservable, so scoring directions only is the honest metric.'],
      fr: ['Les conventions de repère sont là où la géométrie casse : la mauvaise composition des poses donnait un score de direction de 0,47 au lieu de 0,966.', 'Une vérité terrain exacte isole la géométrie ; de vraies vidéos ajoutent erreurs de calibration, flou et valeurs aberrantes — l’étape suivante naturelle.', 'L’échelle monoculaire est inobservable : n’évaluer que les directions est la métrique honnête.'],
    },
    media: [
      { kind: 'img', src: 'media/projects/vo_trajectory.webp', white: true, alt: { en: 'Estimated versus ground-truth trajectory and per-step direction accuracy.', fr: 'Trajectoire estimée et vraie, et précision de direction par pas.' }, caption: { en: 'Repository figure: trajectory shape (scale-free) and per-step direction accuracy.', fr: 'Figure du dépôt : forme de trajectoire (sans échelle) et précision de direction par pas.' }, w: 1400, h: 560 },
      { kind: 'img', src: 'media/projects/triangulation_result.webp', white: true, alt: { en: '3-D points: ground truth versus triangulated, and the two projected views.', fr: 'Points 3D : vérité et triangulation, et les deux vues projetées.' }, caption: { en: 'Repository figure: triangulated vs ground-truth points.', fr: 'Figure du dépôt : points triangulés et vrais.' }, w: 1400, h: 560 },
    ],
    stack: ['Python', 'OpenCV', 'NumPy'],
  },
  {
    slug: 'football-ar',
    period: { en: '2026 – 2027', fr: '2026 – 2027' },
    lede: {
      en: 'A web app that places a 3-D football pitch on a real table through the phone camera, and a visualiser that turns match video into tracked players on that pitch.',
      fr: 'Une application web qui pose un terrain de football 3D sur une vraie table via la caméra du téléphone, et un visualiseur qui transforme une vidéo de match en joueurs suivis sur ce terrain.',
    },
    problem: {
      en: 'Coaches explain tactics on flat boards. The Extended Reality module asked for an AR application; the team chose a tactical board that opens from a link, without installing anything.',
      fr: 'Les entraîneurs expliquent la tactique sur des tableaux plats. Le module de Réalité Étendue demandait une application de RA ; l’équipe a choisi un tableau tactique qui s’ouvre depuis un lien, sans installation.',
    },
    why: {
      en: 'It exercises the whole spatial-computing chain — session management, hit testing, anchoring, rendering, interaction — and, through the visualiser, the vision chain from detection to homography.',
      fr: 'Il mobilise toute la chaîne de l’informatique spatiale — session, hit test, ancrage, rendu, interaction — et, avec le visualiseur, la chaîne de vision de la détection à l’homographie.',
    },
    contribution: {
      en: ['Team of three: Bilel Khlif, Iyed Rachdi, Ghassen Dalleji.', 'My role: scope and requirements, sprint steering, review and merging of most pull requests, the “no invented coordinates” rule for the visualiser, and on-device tests on two dates.', 'Implementation largely AI-assisted (Claude Code, Codex), declared per component in the repository’s attribution file.'],
      fr: ['Équipe de trois : Bilel Khlif, Iyed Rachdi, Ghassen Dalleji.', 'Mon rôle : périmètre et exigences, pilotage des sprints, relecture et fusion de la plupart des pull requests, la règle « aucune coordonnée inventée » pour le visualiseur, et des essais sur téléphone à deux dates.', 'Implémentation largement assistée par IA (Claude Code, Codex), déclarée composant par composant dans le fichier d’attribution du dépôt.'],
    },
    method: {
      en: ['WebXR immersive-ar session with hit testing and anchors; a 60 × 39 cm pitch placed on a real table.', 'WebGPU renderer (three.js r187), progressive web app with a service worker.', 'Tactics: formations (Strategy pattern), undoable commands (Command pattern), 3-D arrows and animated sequences.', 'Visualiser: Roboflow Sports models (players, ball, 32 pitch keypoints), ByteTrack tracking, SigLIP features for team assignment, OpenCV homography to pitch coordinates; synchronised video and 3-D pitch.'],
      fr: ['Session WebXR immersive-ar avec hit test et ancres ; un terrain de 60 × 39 cm posé sur une vraie table.', 'Rendu WebGPU (three.js r187), application web progressive avec service worker.', 'Tactique : formations (patron Strategy), commandes annulables (patron Command), flèches 3D et séquences animées.', 'Visualiseur : modèles Roboflow Sports (joueurs, ballon, 32 points du terrain), suivi ByteTrack, caractéristiques SigLIP pour l’attribution des équipes, homographie OpenCV vers les coordonnées du terrain ; vidéo et terrain 3D synchronisés.'],
    },
    implementation: {
      en: ['WebXR immersive-ar session with hit testing and anchors; three.js r187 with the WebGPU renderer; installable progressive web app with a service worker.', 'Formations as Strategy objects and edits as undoable Commands.', 'Visualiser in Python: Roboflow Sports detections and pitch keypoints, ByteTrack, SigLIP team clustering and an OpenCV homography; analyses run locally on a 4 GB laptop GPU.'],
      fr: ['Session WebXR immersive-ar avec hit test et ancres ; three.js r187 avec le moteur de rendu WebGPU ; application web progressive installable avec service worker.', 'Formations en objets Strategy et modifications en Commands annulables.', 'Visualiseur en Python : détections et points clés du terrain Roboflow Sports, ByteTrack, regroupement d’équipes SigLIP et homographie OpenCV ; analyses exécutées localement sur un GPU portable de 4 Go.'],
    },
    results: {
      en: ['A published app at bilelkhlif.github.io/footballsimulator.', 'Requirements traced with evidence in the repository (54 tracked requirements).', 'Real match analyses run locally on a 4 GB laptop GPU.'],
      fr: ['Une application publiée sur bilelkhlif.github.io/footballsimulator.', 'Exigences tracées avec preuves dans le dépôt (54 exigences suivies).', 'Analyses de matchs réelles exécutées localement sur un GPU portable de 4 Go.'],
    },
    limitations: {
      en: ['Course project; full phone testing of the latest version and the demo video were still to do at the last documentation update.', 'Code largely written by AI assistants under human direction — the value I claim is in specification, steering and review.'],
      fr: ['Projet de cours ; les essais complets sur téléphone de la dernière version et la vidéo de démonstration restaient à faire à la dernière mise à jour de la documentation.', 'Code largement écrit par des assistants IA sous direction humaine — la valeur que je revendique est dans la spécification, le pilotage et la relecture.'],
    },
    learned: {
      en: ['When implementation is AI-assisted, specification and review are the engineering work: the repository traces 54 requirements to evidence.', 'A “no invented coordinates” rule keeps a visualiser honest — players are drawn only where detection and homography place them.', 'Declaring AI assistance component by component keeps authorship claims accurate.'],
      fr: ['Quand l’implémentation est assistée par IA, la spécification et la relecture sont le travail d’ingénierie : le dépôt relie 54 exigences à leurs preuves.', 'Une règle « aucune coordonnée inventée » garde un visualiseur honnête — les joueurs ne sont dessinés que là où la détection et l’homographie les placent.', 'Déclarer l’assistance par IA composant par composant garde les revendications d’auteur exactes.'],
    },
    media: [
      { kind: 'img', src: 'media/projects/football-banner.webp', alt: { en: 'A 3-D football pitch with two teams in formation.', fr: 'Un terrain 3D avec deux équipes en formation.' }, caption: { en: 'Repository banner.', fr: 'Bannière du dépôt.' }, w: 1400, h: 525 },
    ],
    stack: ['WebXR', 'WebGPU', 'three.js', 'JavaScript', 'Python', 'ByteTrack', 'SigLIP', 'OpenCV'],
  },
];

export const caseBySlug = (s: string) => cases.find((c) => c.slug === s)!;
