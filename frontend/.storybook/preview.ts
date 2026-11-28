import type { Preview } from '@storybook/react';
import '../src/styles/tokens.css';
import '../src/styles/base.css';

const customViewports = {
  iphoneSE2020: {
    name: 'iPhone SE (2020) — 375x667',
    styles: {
      width: '375px',
      height: '667px',
    },
    type: 'mobile',
  },
  tablet: {
    name: 'Tablet — 768x1024',
    styles: {
      width: '768px',
      height: '1024px',
    },
    type: 'tablet',
  },
  desktop: {
    name: 'Desktop — 1280x800',
    styles: {
      width: '1280px',
      height: '800px',
    },
    type: 'desktop',
  },
};

const preview: Preview = {
  parameters: {
    layout: 'padded',
    viewport: {
      viewports: customViewports,
      defaultViewport: 'iphoneSE2020',
    },
    backgrounds: {
      default: 'canvas',
      values: [
        { name: 'canvas', value: '#f8fafc' },
        { name: 'white', value: '#ffffff' },
      ],
    },
  },
};

export default preview;
