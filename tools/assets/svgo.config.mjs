const COLOR_ATTRS = ['stroke', 'fill', 'stop-color', 'color'];

const iconColorsToCurrentColor = {
  name: 'kiteIconColorsToCurrentColor',
  fn: () => ({
    element: {
      enter: (node) => {
        for (const attr of COLOR_ATTRS) {
          const v = node.attributes[attr];
          if (v === undefined) continue;
          const val = v.trim().toLowerCase();
          if (val === 'none' || val === 'currentcolor' || val.startsWith('url(')) continue;
          node.attributes[attr] = 'currentColor';
        }
      },
    },
  }),
};

const removeFrameBackground = {
  name: 'kiteRemoveFrameBackground',
  fn: () => ({
    element: {
      enter: (node, parent) => {
        if (node.name !== 'rect' || parent.type !== 'element' || parent.name !== 'svg') return;
        const a = node.attributes;
        const full = (a.width === '24' && a.height === '24') && !a.x && !a.y && !a.stroke;
        if (full && a.fill && a.fill !== 'none') {
          parent.children = parent.children.filter((c) => c !== node);
        }
      },
    },
  }),
};

const sharedPreset = {
  name: 'preset-default',
  params: {
    overrides: {
      cleanupIds: false,
      convertPathData: { floatPrecision: 3 },
    },
  },
};

export function iconConfig(id) {
  return {
    multipass: true,
    js2svg: { pretty: false },
    plugins: [
      removeFrameBackground,
      sharedPreset,
      { name: 'prefixIds', params: { prefix: `kite-icon-${id}`, delim: '-' } },
      iconColorsToCurrentColor,
      { name: 'removeAttrs', params: { attrs: ['data-name', 'class'] } },
    ],
  };
}

export function artConfig(name) {
  return {
    multipass: true,
    js2svg: { pretty: false },
    plugins: [
      sharedPreset,
      'removeDimensions',
      { name: 'prefixIds', params: { prefix: `kite-art-${name}`, delim: '-' } },
    ],
  };
}
