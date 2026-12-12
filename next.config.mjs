import process from "process";
import createMDX from "@next/mdx";

/** @type {import("next").NextConfig} */
const nextConfig = {
  pageExtensions: ["js", "jsx", "md", "mdx", "ts", "tsx"],
  // Keep next dev from writing its own instructions into AGENTS.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

// https://github.com/vercel/next.js/discussions/57555
if (process.env.NODE_ENV === "production") {
  nextConfig.compiler = {
    removeConsole: true,
  };
}

const withMDX = createMDX({
  extension: /\.mdx?$/,
});

// Merge MDX config with Next.js config
export default withMDX(nextConfig);
