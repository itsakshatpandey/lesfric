/** Whether this is the category that time with people falls under when it has no other. */
export const isWithPeople = (category: { name: string }) =>
  category.name.toLowerCase() === 'talking/hanging out';
