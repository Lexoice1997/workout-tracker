import baseConfig from '../../eslint.config.mjs';

export default [
  ...baseConfig,
  {
    files: ['**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['@angular/*', '@web/*', 'react', 'react-native'], message: 'токены — чистые данные: их читают и веб, и React Native' }] },
      ],
    },
  },
];
