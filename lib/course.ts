/** Tidies a typed course, like "compsci  1020" into "COMPSCI 1020". Gives back null if it can't be a course. */
export function courseCode(typed: string): string | null {
  const course = typed.trim().replace(/\s+/g, " ").toUpperCase();
  return /^[A-Z]{2,10} \d{4}[A-Z]?$/.test(course) ? course : null;
}
