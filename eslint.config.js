// Lint rules for the site's scripts and components. Beyond the usual checks, each entry in
// `siteRules` blocks a mistake this site has shipped before.
import astro from 'eslint-plugin-astro';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// What a colour looks like in a script: a hex value, or a colour function given numbers. White and
// black with an alpha carry no hue and may stay.
const hex = '/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i';
const hue = '/(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\\((?!\\s*(0[ ,]+0[ ,]+0|255[ ,]+255[ ,]+255)\\b)\\s*[\\d.]/i';
const lookup = "CallExpression:matches([callee.name=/^(\\$|\\$\\$|need)$/], [callee.property.name=/^(querySelector|querySelectorAll|closest|matches)$/])"; // "#abc" there is an id
const inTokens = 'Colours live in src/styles/tokens.css. Read them with color() or rgb() from space.js.';
// The names cannot be complete; tests/motion.spec.js counts the reads of the running page.
const perFrame = '/^(draw|drawRim|drawSmear|drawMeteors|frame|tick|view|animate|loop|paint)$/';
const siteRules = [
  {
    selector: "VariableDeclarator > MemberExpression.init[property.name='matches']:matches([object.callee.name='matchMedia'], [object.callee.property.name='matchMedia'])",
    message: 'Keep the MediaQueryList and read .matches when you need it: a visitor can change the setting mid-visit. For reduced motion and Save-Data use still() from space.js.',
  },
  {
    selector: "CallExpression[callee.property.name='addEventListener'][arguments.0.value='click'] MemberExpression[property.name=/^(pointerType|pointerId|isPrimary)$/]",
    message: 'iOS reports the click after a touch as a mouse. Decide from the recorded pointerdown and pointerup.',
  },
  {
    selector: `:function[id.name=${perFrame}] CallExpression[callee.property.name='getBoundingClientRect'], :function[id.name=${perFrame}] CallExpression:matches([callee.name='getComputedStyle'], [callee.property.name='getComputedStyle'])`,
    message: 'No layout or style reads in a per-frame function: measure on resize and keep the result.',
  },
  { selector: `:not(${lookup}) > Literal[value=${hex}]`, message: inTokens },
  { selector: `Literal[value=${hue}], TemplateElement[value.raw=${hue}]`, message: inTokens },
  { selector: ':matches(AssignmentExpression[left.property.name=/^(fillStyle|strokeStyle|shadowColor|color|background|backgroundColor|borderColor)$/], CallExpression[callee.property.name="addColorStop"]) > Literal[value=/^(?!(white|black|transparent|none|inherit|initial|unset|revert|currentcolor)$)[a-z]+$/i]', message: inTokens },
  {
    selector: "CallExpression[callee.object.name='window'][callee.property.name='open']",
    message: 'Use a real link, so it works without JavaScript and in every browser.',
  },
];

const calm = [
  { selector: 'Literal[value=/prefers-reduced-motion/], TemplateElement[value.raw=/prefers-reduced-motion/]', message: 'Use still() and onStill() from space.js: they also cover Save-Data and a change made mid-visit.' },
  { selector: "MemberExpression[property.name='saveData'], ObjectPattern > Property[key.name='saveData'], Literal[value='save-data']", message: 'Use still() and onStill() from space.js: they also cover reduced motion and a change made mid-visit.' },
];

export default defineConfig(
  { ignores: ['dist/', '.astro/', '.netlify/', 'src/vendor/', 'test-results/', 'playwright-report/'] },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  tseslint.configs.recommended,
  astro.configs.recommended,
  {
    rules: {
      eqeqeq: 'error',
      'no-duplicate-imports': 'error',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { caughtErrors: 'none' }],
      '@typescript-eslint/no-unused-expressions': ['error', { allowTernary: true, allowShortCircuit: true }],
    },
  },
  // Scripts written inside a component count too (**/*.astro/*).
  { files: ['src/scripts/**', '**/*.astro/*.{js,ts}'], rules: { 'no-restricted-syntax': ['error', ...siteRules, ...calm] } },
  // Where still() and onStill() are made, and the head script that runs before them.
  { files: ['src/scripts/space.js', '**/Base.astro/*.{js,ts}'], rules: { 'no-restricted-syntax': ['error', ...siteRules] } },
);
