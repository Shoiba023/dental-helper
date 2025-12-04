import { useEffect } from "react";

interface SEOProps {
  title: string;
  description: string;
  canonical?: string;
  ogImage?: string;
  ogType?: string;
}

export function SEO({ 
  title, 
  description, 
  canonical,
  ogImage = "/og-image.png",
  ogType = "website"
}: SEOProps) {
  useEffect(() => {
    document.title = `${title} | DentalLeadGenius`;
    
    const setMeta = (name: string, content: string, isProperty = false) => {
      const attr = isProperty ? "property" : "name";
      let meta = document.querySelector(`meta[${attr}="${name}"]`);
      if (!meta) {
        meta = document.createElement("meta");
        meta.setAttribute(attr, name);
        document.head.appendChild(meta);
      }
      meta.setAttribute("content", content);
    };

    setMeta("description", description);
    setMeta("og:title", `${title} | DentalLeadGenius`, true);
    setMeta("og:description", description, true);
    setMeta("og:type", ogType, true);
    setMeta("og:image", ogImage, true);
    setMeta("og:site_name", "DentalLeadGenius", true);
    setMeta("twitter:card", "summary_large_image");
    setMeta("twitter:title", `${title} | DentalLeadGenius`);
    setMeta("twitter:description", description);

    if (canonical) {
      let link = document.querySelector('link[rel="canonical"]');
      if (!link) {
        link = document.createElement("link");
        link.setAttribute("rel", "canonical");
        document.head.appendChild(link);
      }
      link.setAttribute("href", canonical);
    }

    return () => {
      document.title = "DentalLeadGenius";
    };
  }, [title, description, canonical, ogImage, ogType]);

  return null;
}

export default SEO;
