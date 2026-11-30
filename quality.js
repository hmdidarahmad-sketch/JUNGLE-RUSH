// Graphics quality tiers. One place that controls how far the renderer
// pushes shadows/post-processing/foliage density, so Low stays close to the
// original game's performance profile and High spends the extra budget on
// the cinematic effects from the photorealism brief.
export const QUALITY_PRESETS = {
  low: {
    label: 'Low',
    shadows: false,
    shadowMapSize: 512,
    pixelRatioCap: 1.25,
    postFX: false,
    bloom: false,
    ssao: false,
    waterEnabled: true,
    godraysEnabled: false,
    leafCardsPerCanopy: 3,
    fernBlades: 3,
    rockClusterMax: 2,
    fogFar: 0.42,
    decorDensity: 0.7,
    backdropTreeCount: 10,
  },
  medium: {
    label: 'Medium',
    shadows: true,
    shadowMapSize: 1024,
    pixelRatioCap: 1.75,
    postFX: true,
    bloom: true,
    ssao: false,
    waterEnabled: true,
    godraysEnabled: true,
    leafCardsPerCanopy: 5,
    fernBlades: 5,
    rockClusterMax: 3,
    fogFar: 0.5,
    decorDensity: 1.0,
    backdropTreeCount: 18,
  },
  high: {
    label: 'High',
    shadows: true,
    shadowMapSize: 2048,
    pixelRatioCap: 2,
    postFX: true,
    bloom: true,
    ssao: true,
    waterEnabled: true,
    godraysEnabled: true,
    leafCardsPerCanopy: 7,
    fernBlades: 7,
    rockClusterMax: 4,
    fogFar: 0.58,
    decorDensity: 1.3,
    backdropTreeCount: 26,
  },
};

export function getQuality(name) {
  return QUALITY_PRESETS[name] || QUALITY_PRESETS.medium;
}
