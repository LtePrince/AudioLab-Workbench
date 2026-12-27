import type { NextConfig } from "next";

const config: NextConfig = {
  outputFileTracingRoot: __dirname,
  devIndicators: false,
  poweredByHeader: false,
  agentRules: false,
  experimental: { cpus: 2, useTypeScriptCli: false, agentUpgrade: false },
};

export default config;
