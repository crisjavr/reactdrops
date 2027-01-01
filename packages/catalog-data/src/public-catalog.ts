import type { ComponentMetadata } from '@reactdrops/component-schema';
import fractalGlassJson from './components/fractal-glass.json';
import refractedTextJson from './components/refracted-text.json';
import liquidGlassLogoJson from './components/liquid-glass-logo.json';
import radialEchoJson from './components/radial-echo.json';
import ballChainBadgeJson from './components/ball-chain-badge.json';
import enamelBadgeJson from './components/enamel-badge.json';
import glassSlabLogoJson from './components/glass-slab-logo.json';
import fluidAgentOrbJson from './components/fluid-agent-orb.json';
import topographicTerrainJson from './components/topographic-terrain.json';
import fanGalleryJson from './components/fan-gallery.json';
import shapePhysicsJson from './components/shape-physics.json';
import topographicFlowJson from './components/topographic-flow.json';
import chromaticButtonJson from './components/chromatic-button.json';
import showcasePointerJson from './components/showcase-pointer.json';
import soapBubbleJson from './components/soap-bubble.json';
import depthFieldJson from './components/depth-field.json';
import fluidRipplesJson from './components/fluid-ripples.json';
import { isPublishedComponent } from './publication.mjs';
export type { ComponentMetadata } from '@reactdrops/component-schema';
export { isPublishedComponent, componentPath } from './publication.mjs';
export const fluidAgentOrb = fluidAgentOrbJson as ComponentMetadata;
export const liquidGlassOrb = fluidAgentOrb;
export const topographicTerrain = topographicTerrainJson as ComponentMetadata;
export const fanGallery = fanGalleryJson as ComponentMetadata;
export const shapePhysics = shapePhysicsJson as ComponentMetadata;
export const topographicFlow = topographicFlowJson as ComponentMetadata;
export const chromaticButton = chromaticButtonJson as ComponentMetadata;
export const liquidGlassLogo = liquidGlassLogoJson as ComponentMetadata;
export const radialEcho = radialEchoJson as ComponentMetadata;
export const ballChainBadge = ballChainBadgeJson as ComponentMetadata;
export const enamelBadge = enamelBadgeJson as ComponentMetadata;
export const glassSlabLogo = glassSlabLogoJson as ComponentMetadata;
export const fractalGlass = fractalGlassJson as ComponentMetadata;
export const refractedText = refractedTextJson as ComponentMetadata;
export const showcasePointer = showcasePointerJson as ComponentMetadata;
export const soapBubble = soapBubbleJson as ComponentMetadata;
export const depthField = depthFieldJson as ComponentMetadata;
export const fluidRipples = fluidRipplesJson as ComponentMetadata;
export const components = [
  ballChainBadge,
  radialEcho,
  enamelBadge,
  glassSlabLogo,
  fluidRipples,
  depthField,
  soapBubble,
  showcasePointer,
  refractedText,
  fractalGlass,
  liquidGlassLogo,
  fluidAgentOrb,
  topographicTerrain,
  fanGallery,
  shapePhysics,
  topographicFlow,
  chromaticButton,
].filter(isPublishedComponent);
export const publishedComponents = components;
export const visibleComponents = components;
