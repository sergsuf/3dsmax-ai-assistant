// 3ds Max MCP (Model Context Protocol) Client
// Connects to a real 3ds Max MCP server if MCP_SERVER_URL is set,
// otherwise uses a realistic built-in 3ds Max scene simulator for testing.

export const MCP_TOOLS = [
  {
    name: 'get_scene_stats',
    description: 'Отримати статистику сцени 3ds Max (полігони, об’єкти, пам’ять, рендерер)',
    keywords: ['сцена', 'статистика', 'полігони', 'пам\'ять', 'об\'єкти', 'аналіз сцени', 'scene', 'stats']
  },
  {
    name: 'check_lighting',
    description: 'Перевірити джерела світла (CoronaLight, VRayLight, Sun, HDRI, LightMix)',
    keywords: ['світло', 'освітлення', 'лампа', 'hdri', 'sun', 'lightmix', 'light']
  },
  {
    name: 'check_materials',
    description: 'Перевірити матеріали на високий Albedo, відсутні текстури та важкий Displacement',
    keywords: ['матеріал', 'текстур', 'albedo', 'displacement', 'missing', 'material']
  },
  {
    name: 'list_heavy_modifiers',
    description: 'Знайти важкі модифікатори (TurboSmooth з високими ітераціями, Hair&Fur)',
    keywords: ['модифікатор', 'turbosmooth', 'ітерації', 'гальмує', 'в\'юпорт', 'modifier']
  }
];

const SIMULATED_SCENE_DATA = {
  get_scene_stats: {
    sceneName: 'Interior_LivingRoom_v04.max',
    renderer: 'Corona Renderer 12',
    totalPolygons: 14850200,
    objectsCount: 1240,
    instancesCount: 410,
    proxiesCount: 18,
    ramUsageGB: 24.6,
    warnings: [
      'Висока кількість полігонів (14.8M). Рекомендовано конвертувати диван та декор у Corona Proxy.',
      'Знайдено 45 копій стільців замість Instance.'
    ]
  },
  check_lighting: {
    lightsCount: 14,
    coronaSun: true,
    hdriEnvironment: 'noon_sky_4k.exr',
    lightMixEnabled: false,
    warnings: [
      'LightMix вимкнено — увімкніть його для швидкого налаштування балансу світла без перерендеру.',
      '2 CoronaLight мають занадто високу інтенсивність (Intensity > 80), що може давати шум (fireflies).'
    ]
  },
  check_materials: {
    totalMaterials: 86,
    missingTextures: ['wood_oak_bump.jpg', 'fabric_linen_roughness.png'],
    highAlbedoMaterials: ['Wall_PureWhite_Mtl (RGB 250, 250, 250)'],
    displacementCount: 6,
    warnings: [
      'Матеріал Wall_PureWhite_Mtl має Albedo RGB(250,250,250) — знизьте до 210–220, щоб прибрати зайвий шум.',
      'Відсутні 2 текстури (Missing External Files). Відкрийте Shift+T (Asset Tracking).'
    ]
  },
  list_heavy_modifiers: {
    heavyObjects: [
      { name: 'Sofa_Velvet_01', modifier: 'TurboSmooth', viewportIters: 3, renderIters: 3 },
      { name: 'Curtain_Left', modifier: 'TurboSmooth', viewportIters: 2, renderIters: 2 },
      { name: 'Rug_Living', modifier: 'Hair and Fur', status: 'Active in viewport' }
    ],
    warnings: [
      'На об’єкті Sofa_Velvet_01 встановлено TurboSmooth Iterations = 3 у в’юпорті. Зменште до 0–1 (залиште Render Iters = 3).'
    ]
  }
};

export async function callMcpTool(toolName) {
  const mcpUrl = process.env.MCP_SERVER_URL;

  if (mcpUrl) {
    try {
      const res = await fetch(`${mcpUrl.replace(/\/$/, '')}/tools/${toolName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      if (res.ok) {
        return { source: 'live-mcp', tool: toolName, data: await res.json() };
      }
    } catch (err) {
      console.warn(`MCP server unreachable (${err.message}), falling back to simulator.`);
    }
  }

  const data = SIMULATED_SCENE_DATA[toolName] || SIMULATED_SCENE_DATA.get_scene_stats;
  return { source: '3dsmax-mcp-simulator', tool: toolName, data };
}

export function detectMcpToolForQuery(query) {
  const q = query.toLowerCase();
  for (const tool of MCP_TOOLS) {
    if (tool.keywords.some((kw) => q.includes(kw))) {
      return tool.name;
    }
  }
  return null;
}
