import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  // The desktop browser opens the dev server by this host, not localhost.
  allowedDevOrigins: ["172.30.0.2"],
};

export default withNextIntl(nextConfig);
