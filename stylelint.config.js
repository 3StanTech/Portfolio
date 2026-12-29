// Style rules for src/styles. Every colour is a token (DESIGN.md, section 2): only tokens.css may
// hold a colour with a hue, however it is written. Neutral white and black overlays may stay inline.
const hue = '/rgba?\\((?!\\s*(?:var\\(|0[\\s,]+0[\\s,]+0\\b|255[\\s,]+255[\\s,]+255\\b))/i';

/** @type {import('stylelint').Config} */
export default {
  reportNeedlessDisables: true,
  rules: {
    'annotation-no-unknown': true,
    'at-rule-no-unknown': true,
    'block-no-empty': true,
    'color-no-hex': [true, { message: 'Add the colour to tokens.css and use its token.' }],
    // A mask is not a colour: black there means "shown".
    'color-named': ['never', { ignoreProperties: ['/mask/'], message: 'Add the colour to tokens.css and use its token.' }],
    'function-disallowed-list': [['/^(hsla?|hwb|lab|lch|oklab|oklch|color)$/i'], { message: 'Add the colour to tokens.css and use its token.' }],
    'declaration-block-no-duplicate-custom-properties': true,
    'declaration-block-no-duplicate-properties': [true, { ignore: ['consecutive-duplicates-with-different-values'] }],
    'declaration-block-no-shorthand-property-overrides': true,
    // `outline: none` has hidden the keyboard focus ring before.
    'declaration-property-value-disallowed-list': [{ '/^/': [hue], '/^outline(-width)?$/': ['none', '0'] }, { message: 'Use a token for a colour, and keep the focus outline.' }],
    'keyframe-block-no-duplicate-selectors': true,
    'media-feature-name-no-unknown': true,
    'no-duplicate-at-import-rules': true,
    'no-unknown-animations': true,
    'property-no-unknown': [true, { ignoreProperties: ['corner-shape'] }],
    'selector-pseudo-class-no-unknown': true,
    'selector-pseudo-element-no-unknown': true,
    'selector-type-no-unknown': true,
    'unit-no-unknown': true,
  },
  overrides: [{ files: ['src/styles/tokens.css'], rules: { 'color-no-hex': null, 'color-named': null, 'function-disallowed-list': null, 'declaration-property-value-disallowed-list': null } }],
};
