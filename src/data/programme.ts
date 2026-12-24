// Copy for the self-sustainability sections of the landing page. Nothing here
// is a measured result: figures come from the API or are not shown.

export const cycle = [
  { key: "receive", word: "Receive", line: "A verified home receives funding for a business it has planned and costed.", icon: "M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" },
  { key: "build", word: "Build", line: "They buy the seed, the hens or the tools, and train the people who will run it.", icon: "M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.7-.3-.3-2.7z" },
  { key: "grow", word: "Grow", line: "The business starts to earn. Its income goes to the children's needs first.", icon: "M12 21v-9m0 0C12 8 9 5.5 4 5.5 4 10 7 12 12 12Zm0-2c0-4 3-6.5 8-6.5 0 5-3 7.5-8 7.5" },
  { key: "repay", word: "Repay", line: "As it earns, the home repays its funding on a schedule both sides agreed.", icon: "M3 7h15l-3-3M21 17H6l3 3" },
  { key: "give", word: "Give back", line: "Once it has a reserve and a surplus, it helps fund the next home in line.", icon: "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" },
  { key: "repeat", word: "Repeat", line: "That home does the same for another. Each one that succeeds helps the next begin.", icon: "M4 12a8 8 0 0 1 13.7-5.600L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 0 1-13.7 5.600L4 15.500M4 20v-4.500h4.5" },
] as const;

export const income = [
  { name: "Growing crops", href: "/projects", icon: "M12 21v-9m0 0C12 8 9 5.5 4 5.5 4 10 7 12 12 12Zm0-2c0-4 3-6.5 8-6.5 0 5-3 7.5-8 7.5" },
  { name: "Chicken farming", href: "/businesses", icon: "M12 3c3.5 0 6.5 5.5 6.5 10a6.5 6.5 0 0 1-13 0C5.5 8.5 8.5 3 12 3Z" },
  { name: "Small businesses", href: "/businesses", icon: "M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 20v-5h4v5" },
  { name: "Our marketplace", href: "/marketplace", icon: "M6 8h12l1 13H5L6 8Zm3 0V6a3 3 0 0 1 6 0v2" },
  { name: "Gifts and fundraising", href: "/#sponsor", icon: "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" },
] as const;

export const priorities = [
  { name: "The children", line: "Food, school, healthcare and a safe place to live." },
  { name: "Running the home", line: "Staff, upkeep and the costs of the farm and businesses." },
  { name: "A safety reserve", line: "Savings, so one bad harvest never reaches the children." },
  { name: "The next home", line: "Only what is left over goes on to help another orphanage." },
] as const;

export const applySteps = [
  { name: "Tell us about your home", line: "The children you care for, your finances, your land and your plan. Save it and come back any time." },
  { name: "Confirm who you are", line: "Photograph your ID and take three selfies. A member of our team reviews them." },
  { name: "We check the organisation", line: "Your registration, your address and how you keep children safe." },
  { name: "Join the public lineup", line: "With your permission, supporters can see your project and what it needs." },
] as const;

export type RoadmapState = "first" | "next" | "later";
export const roadmap: { name: string; line: string; state: RoadmapState }[] = [
  { name: "Applications and identity checks", line: "Homes apply online and confirm who they are.", state: "first" },
  { name: "Organisation checks and the public lineup", line: "Verified homes appear with their project and need.", state: "next" },
  { name: "A dashboard for every partner home", line: "Milestones, monthly reports, requests and achievements.", state: "next" },
  { name: "World map and impact numbers", line: "Homes, children and countries, counted from our records.", state: "next" },
  { name: "Funding, repayments and giving back", line: "Opens only after legal review in each country. The map will then show who helped whom.", state: "later" },
];
