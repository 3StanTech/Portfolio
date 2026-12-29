// Lint rules for the site's scripts and components. Beyond the usual checks, each entry in
// `siteRules` blocks a mistake this site has shipped before.
import astro from 'eslint-plugin-astro';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const perFrame = '/^(draw|drawRim|drawSmear|drawMeteors|frame|tick|view)$/';
const siteRules = [
  {
    selector: "VariableDeclarator > MemberExpression.init[property.name='matches'][object.callee.name='matchMedia']",
    message: 'Keep the MediaQueryList and read .matches when you need it: a visitor can change the setting mid-visit. For reduced motion and Save-Data use still() from space.js.',
  },
  {
    selector: "CallExpression[callee.property.name='addEventListener'][arguments.0.value='click'] MemberExpression[property.name=/^(pointerType|pointerId|isPrimary)$/]",
    message: 'iOS reports the click after a touch as a mouse. Decide from the recorded pointerdown and pointerup.',
  },
  {
    selector: `:function[id.name=${perFrame}] CallExpression[callee.property.name='getBoundingClientRect'], :function[id.name=${perFrame}] CallExpression[callee.name='getComputedStyle']`,
    message: 'No layout or style reads in a per-frame function: measure on resize and keep the result.',
  },
  {
    selector: "Literal[value=/^#[0-9a-f]{3,8}$/i]",
    message: 'Colours live in src/styles/tokens.css. Read them with color() or rgb() from space.js.',
  },
  {
    selector: "CallExpression[callee.object.name='window'][callee.property.name='open']",
    message: 'Use a real link, so it works without JavaScript and in every browser.',
  },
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
  { files: ['src/scripts/**'], rules: { 'no-restricted-syntax': ['error', ...siteRules] } },
);
