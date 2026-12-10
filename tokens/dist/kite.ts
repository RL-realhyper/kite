export const tokens = {
  "color": {
    "day": {
      "pearl": "#FBFDFF",
      "mist": "#EAF3FF",
      "sky": "#BFDDFF",
      "azure": "#6FB1FF",
      "deep-sky": "#2F6BFF",
      "deep-sky-ink": "#2257E6",
      "halo-gold": "#FFD98A",
      "blush": "#FFE3EC",
      "lavender": "#E6E0FF",
      "slate-navy": "#0E1A33"
    },
    "twilight": {
      "midnight": "#070B1C",
      "dusk-indigo": "#141B3D",
      "violet-haze": "#3A3470",
      "rose-glow": "#F3A6C8",
      "star-white": "#F5F7FF",
      "azure": "#6FB1FF"
    },
    "contrast": {
      "black": "#000000",
      "white": "#FFFFFF",
      "yellow": "#FFE500",
      "cyan": "#00E5FF"
    }
  },
  "font": {
    "family": {
      "ui": [
        "Plus Jakarta Sans Variable",
        "Plus Jakarta Sans",
        "system-ui",
        "sans-serif"
      ],
      "display": [
        "Instrument Serif",
        "Georgia",
        "serif"
      ],
      "mono": [
        "Geist Mono Variable",
        "Geist Mono",
        "ui-monospace",
        "monospace"
      ]
    },
    "weight": {
      "regular": 400,
      "medium": 500,
      "semibold": 600,
      "bold": 700
    },
    "size": {
      "2xs": 12,
      "xs": 13,
      "sm": 14,
      "md": 16,
      "lg": 18,
      "xl": 20,
      "2xl": 24,
      "3xl": 30,
      "4xl": 38,
      "5xl": 48,
      "6xl": 64,
      "7xl": 80
    },
    "line-height": {
      "tight": 1.1,
      "snug": 1.3,
      "normal": 1.5
    }
  },
  "space": {
    "0": 0,
    "1": 4,
    "2": 8,
    "3": 12,
    "4": 16,
    "5": 20,
    "6": 24,
    "8": 32,
    "10": 40,
    "12": 48,
    "16": 64,
    "20": 80,
    "24": 96,
    "0-5": 2
  },
  "radius": {
    "xs": 8,
    "sm": 12,
    "md": 16,
    "lg": 20,
    "xl": 24,
    "2xl": 28,
    "pill": 999
  },
  "blur": {
    "glass-sm": 12,
    "glass": 24,
    "glass-lg": 40
  },
  "stroke": {
    "hairline": 1,
    "icon": 1.75,
    "focus": 2
  },
  "motion": {
    "duration": {
      "instant": 90,
      "fast": 160,
      "base": 240,
      "slow": 400,
      "slower": 640,
      "cinematic": 1200
    },
    "easing": {
      "standard": [
        0.2,
        0,
        0,
        1
      ],
      "emphasized": [
        0.05,
        0.7,
        0.1,
        1
      ],
      "exit": [
        0.3,
        0,
        1,
        1
      ],
      "drift": [
        0.45,
        0,
        0.55,
        1
      ]
    },
    "spring": {
      "soft": {
        "stiffness": 120,
        "damping": 20
      },
      "snappy": {
        "stiffness": 380,
        "damping": 30
      },
      "floaty": {
        "stiffness": 60,
        "damping": 12
      }
    },
    "stagger": {
      "child": 40
    }
  }
} as const;

export const themes = {
  "day": {
    "bg": {
      "canvas": "#FBFDFF",
      "sky-top": "#BFDDFF",
      "sky-bottom": "#EAF3FF",
      "surface": "#FFFFFFB8",
      "surface-strong": "#FBFDFF",
      "surface-sunken": "#EAF3FF"
    },
    "text": {
      "primary": "#0E1A33",
      "secondary": "#0E1A33B3",
      "on-accent": "#FBFDFF",
      "link": "#2257E6"
    },
    "accent": {
      "default": "#2F6BFF",
      "strong": "#2257E6",
      "soft": "#6FB1FF",
      "halo": "#FFD98A",
      "blush": "#FFE3EC",
      "lavender": "#E6E0FF"
    },
    "border": {
      "luminous": "#FFFFFFCC",
      "subtle": "#0E1A331F"
    },
    "focus": {
      "ring": "#2F6BFF"
    },
    "shadow": {
      "color": "#2F6BFF24"
    }
  },
  "twilight": {
    "bg": {
      "canvas": "#070B1C",
      "sky-top": "#070B1C",
      "sky-bottom": "#3A3470",
      "surface": "#141B3DB8",
      "surface-strong": "#141B3D",
      "surface-sunken": "#070B1C"
    },
    "text": {
      "primary": "#F5F7FF",
      "secondary": "#F5F7FFB3",
      "on-accent": "#070B1C",
      "link": "#6FB1FF"
    },
    "accent": {
      "default": "#6FB1FF",
      "strong": "#6FB1FF",
      "soft": "#3A3470",
      "halo": "#F3A6C8",
      "blush": "#F3A6C8",
      "lavender": "#3A3470"
    },
    "border": {
      "luminous": "#F5F7FF2E",
      "subtle": "#F5F7FF1F"
    },
    "focus": {
      "ring": "#6FB1FF"
    },
    "shadow": {
      "color": "#00000066"
    }
  },
  "high-contrast": {
    "bg": {
      "canvas": "#000000",
      "sky-top": "#000000",
      "sky-bottom": "#000000",
      "surface": "#000000",
      "surface-strong": "#000000",
      "surface-sunken": "#000000"
    },
    "text": {
      "primary": "#FFFFFF",
      "secondary": "#FFFFFF",
      "on-accent": "#000000",
      "link": "#00E5FF"
    },
    "accent": {
      "default": "#FFE500",
      "strong": "#FFE500",
      "soft": "#00E5FF",
      "halo": "#FFE500",
      "blush": "#FFFFFF",
      "lavender": "#FFFFFF"
    },
    "border": {
      "luminous": "#FFFFFF",
      "subtle": "#FFFFFF"
    },
    "focus": {
      "ring": "#FFE500"
    },
    "shadow": {
      "color": "#00000000"
    }
  },
  "oled": {
    "bg": {
      "canvas": "#000000",
      "sky-top": "#000000",
      "sky-bottom": "#05060D",
      "surface": "#0B0D16",
      "surface-strong": "#10131F",
      "surface-sunken": "#000000"
    },
    "text": {
      "primary": "#E4E7F2",
      "secondary": "#9AA1B8",
      "on-accent": "#000000",
      "link": "#6FB1FF"
    },
    "accent": {
      "default": "#6FB1FF",
      "strong": "#6FB1FF",
      "soft": "#141833",
      "halo": "#C98AA8",
      "blush": "#C98AA8",
      "lavender": "#161A33"
    },
    "border": {
      "luminous": "#FFFFFF1A",
      "subtle": "#FFFFFF14"
    },
    "focus": {
      "ring": "#6FB1FF"
    },
    "shadow": {
      "color": "#00000000"
    }
  }
} as const;

export type Tokens = typeof tokens;
export type ThemeName = keyof typeof themes;
export type Theme = (typeof themes)[ThemeName];
export const themeNames = ["day","twilight","high-contrast","oled"] as const satisfies readonly ThemeName[];
