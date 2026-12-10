import { describe, expect, it } from "vitest";

import { isValidIsbn, normalizeIsbn } from "@/lib/isbn";

describe("isbn", () => {
  it("accepts a real ISBN-13 and ISBN-10, with or without dashes", () => {
    expect(isValidIsbn("9788535914849")).toBe(true);
    expect(isValidIsbn("978-85-359-1484-9")).toBe(true);
    expect(isValidIsbn("85-325-3078-8")).toBe(true);
  });

  it("rejects a wrong check digit and other barcodes", () => {
    expect(isValidIsbn("9788535914848")).toBe(false);
    expect(isValidIsbn("12345")).toBe(false);
  });

  it("strips everything but the code", () => {
    expect(normalizeIsbn(" 978-85 359-1484-9 ")).toBe("9788535914849");
  });
});
