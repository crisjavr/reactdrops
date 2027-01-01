import type { ComponentMetadata } from '@reactdrops/catalog-data/catalog';
import { componentPath } from '@reactdrops/catalog-data/publication';
import { Link } from 'react-router';
import radialEchoPreview from './assets/radial-echo-preview.webp';
import depthFieldPreview from './assets/depth-field-preview.webp';
import fractalGlassPreview from './assets/fractal-glass-preview.webp';
import refractedTextPreview from './assets/refracted-text-preview.webp';
import liquidGlassOrbPreview from './assets/liquid-glass-orb-preview.webp';
import topographicTerrainPreview from './assets/topographic-terrain-preview.webp';
import fanGalleryPreview from './assets/fan-gallery-preview.webp';
import shapePhysicsPreview from './assets/shape-physics-preview.webp';
import topographicFlowPreview from './assets/topographic-flow-preview.webp';
import chromaticButtonPreview from './assets/chromatic-button-preview.webp';
import fluidRipplesPreview from './assets/fluid-ripples-preview.webp';
import ballChainBadgePreviewDark from './assets/ball-chain-badge-preview-dark.webp';
import ballChainBadgePreviewLight from './assets/ball-chain-badge-preview-light.webp';
import enamelBadgePreviewDark from './assets/enamel-badge-preview-dark.webp';
import glassSlabLogoPreviewDark from './assets/glass-slab-logo-preview-dark.webp';
import enamelBadgePreviewLight from './assets/enamel-badge-preview-light.webp';
import glassSlabLogoPreviewLight from './assets/glass-slab-logo-preview-light.webp';
import liquidGlassLogoPreviewDark from './assets/liquid-glass-logo-preview-dark.webp';
import liquidGlassLogoPreviewLight from './assets/liquid-glass-logo-preview-light.webp';
import showcasePointerPreview from './assets/showcase-pointer-preview.svg';
import soapBubblePreview from './assets/soap-bubble/button.webp';
import soapBubblePreviewLight from './assets/soap-bubble/button-light.webp';

// Cards with one preview per site theme; CSS shows the one matching the page.
const themedPreviews: Record<string, { dark: string; light: string }> = {
  'ball-chain-badge': { dark: ballChainBadgePreviewDark, light: ballChainBadgePreviewLight },
  'enamel-badge': { dark: enamelBadgePreviewDark, light: enamelBadgePreviewLight },
  'glass-slab-logo': { dark: glassSlabLogoPreviewDark, light: glassSlabLogoPreviewLight },
  'liquid-glass-logo': { dark: liquidGlassLogoPreviewDark, light: liquidGlassLogoPreviewLight },
  'soap-bubble': { dark: soapBubblePreview, light: soapBubblePreviewLight },
};

export function CatalogComponentCard({ component }: { component: ComponentMetadata }) {
  const isOrb = component.slug === 'liquid-glass-orb';
  const preview =
    component.slug === 'depth-field'
      ? depthFieldPreview
      : component.slug === 'fluid-ripples'
        ? fluidRipplesPreview
        : component.slug === 'showcase-pointer'
          ? showcasePointerPreview
          : component.slug === 'refracted-text'
            ? refractedTextPreview
            : component.slug === 'fractal-glass'
              ? fractalGlassPreview
              : isOrb
                ? liquidGlassOrbPreview
                : component.slug === 'topographic-terrain'
                  ? topographicTerrainPreview
                  : component.slug === 'fan-gallery'
                    ? fanGalleryPreview
                    : component.slug === 'shape-physics'
                      ? shapePhysicsPreview
                      : component.slug === 'topographic-flow'
                        ? topographicFlowPreview
                        : component.slug === 'chromatic-button'
                          ? chromaticButtonPreview
                          : component.slug === 'radial-echo'
                            ? radialEchoPreview
                            : null;
  const themed = themedPreviews[component.slug];
  return (
    <Link
      className="components-catalog-card is-static-preview"
      to={componentPath(component)}
      aria-label={`View ${component.name}`}
    >
      <span className="components-card-preview">
        {themed &&
          (['dark', 'light'] as const).map((theme) => (
            <img
              key={theme}
              className={`components-card-preview-image is-theme-${theme}`}
              src={themed[theme]}
              style={
                component.slug === 'soap-bubble'
                  ? {
                      objectFit: 'contain',
                      padding: '6%',
                      boxSizing: 'border-box',
                      background: theme === 'light' ? '#f7f7f8' : '#000',
                    }
                  : undefined
              }
              alt=""
              width={1280}
              height={720}
              decoding="async"
            />
          ))}
        {preview && (
          <img
            className="components-card-preview-image"
            src={preview}
            alt=""
            width={1280}
            height={isOrb ? 689 : 720}
            decoding="async"
          />
        )}
      </span>
      <span className="components-card-footer">
        <span className="components-card-copy">
          <strong>{component.name}</strong>
          <span>
            {component.family.name} · {component.access === 'free' ? 'Free' : 'Pro'}
          </span>
        </span>
        <span className="components-card-arrow">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M6 14 14 6M8 6h6v6" />
          </svg>
        </span>
      </span>
    </Link>
  );
}
