import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../../components/admin/AcademicEntityManager", () => ({
  AcademicEntityManager: ({ config }: { config: { titlePlural: string } }) => (
    <div data-testid="entity-manager">{config.titlePlural}</div>
  ),
}));

import { AcademicEntityPage } from "./AcademicEntityPage";

describe("AcademicEntityPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders empty state for unknown academic entity key", () => {
    render(
      <MemoryRouter initialEntries={["/admin/academic/unknown-entity"]}>
        <Routes>
          <Route path="/admin/academic/:entityKey" element={<AcademicEntityPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText("Unknown academic entity")).toBeTruthy();
  });

  it("mounts AcademicEntityManager for valid entity key", () => {
    render(
      <MemoryRouter initialEntries={["/admin/academic/subjects"]}>
        <Routes>
          <Route path="/admin/academic/:entityKey" element={<AcademicEntityPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByTestId("entity-manager").textContent).toBe("Subjects");
  });
});
