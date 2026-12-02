import next from "eslint-config-next";

const config = [
  { ignores: [".next/**", "node_modules/**", "src/generated/**", ".venv/**", ".data/**", "artifacts/**"] },
  ...next,
];

export default config;
