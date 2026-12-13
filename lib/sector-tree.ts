/**
 * HTGF's sector → focus-area split, copied from the portfolio filter on
 * htgf.de. Each sector button carries `data-filter-select-by` with the
 * focus-area ids it opens. A focus area can belong to more than one sector.
 * Labels match the names stored on companies.
 */
export type SectorGroup = {
  name: string;
  /** False when the header itself is not a label on any company. */
  selectable: boolean;
  children: string[];
};

export const SECTOR_TREE: { name: string; children: readonly string[] }[] = [
  { name: "Agritech & Food", children: ["Agritech", "Food"] },
  {
    name: "Chemistry & Industrial Biotech",
    children: [
      "Carbon Capture & Utilization",
      "Industrial Biotech",
      "Performance Materials",
      "Sensor Technology & Digital Chemistry",
      "Sustainable Raw Materials",
    ],
  },
  {
    name: "Climate Tech",
    children: [
      "Circular Economy",
      "ClimateTech & Energy Software",
      "Energy Generation",
      "Energy Storage",
      "Green Chemicals",
      "Mobility & Logistics",
    ],
  },
  {
    name: "Deep Tech",
    children: [
      "Advanced Materials",
      "Defense Tech",
      "New Space",
      "Optics/Photonics",
      "Quantum",
      "Semiconductors",
    ],
  },
  { name: "Diagnostics & R&D Tools", children: ["Diagnostics", "R&D Tools"] },
  {
    name: "Digital Health",
    children: ["Digital Therapeutics", "Healthcare IT / Infrastructure", "Other"],
  },
  {
    name: "Digital Tech",
    children: [
      "AI Infrastructure",
      "Business Software",
      "ClimateTech & Energy Software",
      "ConsumerTech",
      "Cyber Security",
      "Data Analytics",
      "Developer Tools",
      "Digital Therapeutics",
      "EdTech",
      "Fintech",
      "Future of Work",
      "GovTech",
      "Healthcare IT / Infrastructure",
      "Industrial Software",
      "InfraTech",
      "InsurTech",
      "Marketing",
      "Mobility & Logistics",
      "Productivity Tools",
      "PropTech / Contruction Tech",
      "RegTech / LegalTech",
      "Retail / e-Commerce",
      "Vertical OS",
    ],
  },
  {
    name: "Industrial Tech",
    children: [
      "Industrial Software",
      "Mobility & Logistics",
      "PropTech / Contruction Tech",
      "Robotics & Automation",
      "Sensor Tech",
    ],
  },
  {
    name: "MedTech",
    children: [
      "Aesthetics",
      "Cardiac Devices",
      "Emergency care",
      "Endoscopy",
      "Gastrointestinal",
      "Imaging & Navigation",
      "Neuromodulation",
      "New Materials",
      "Orthopedics",
      "Patient monitoring",
      "Rehabilitation",
    ],
  },
  {
    name: "Pharmaceuticals",
    children: [
      "Cardiology",
      "Drug Delivery",
      "Gene Therapy",
      "Hearing Loss",
      "Immunology",
      "Infectious diseases",
      "Metabolic Diseases",
      "Neurology",
      "Oncology",
      "Pain",
      "Regulatory",
      "Rejuventation",
    ],
  },
];

/** Groups the labels that actually appear on companies, in HTGF's order. */
export function sectorGroups(labels: Iterable<string>): SectorGroup[] {
  const present = new Set(labels);
  const known = new Set<string>();
  const groups: SectorGroup[] = [];

  for (const group of SECTOR_TREE) {
    known.add(group.name);
    for (const child of group.children) known.add(child);
    const children = group.children.filter((child) => present.has(child));
    if (!present.has(group.name) && children.length === 0) continue;
    groups.push({
      name: group.name,
      selectable: present.has(group.name),
      children,
    });
  }

  const extra = [...present]
    .filter((label) => !known.has(label))
    .sort((a, b) => a.localeCompare(b, "de"));
  for (const label of extra) {
    groups.push({ name: label, selectable: true, children: [] });
  }
  return groups;
}
