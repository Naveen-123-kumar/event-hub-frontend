import { fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { SearchInput } from "./search-input";

describe("SearchInput", () => {
  it("keeps clear available while showing a loading indicator", () => {
    const onChange = vi.fn();
    render(createElement(SearchInput, { value: "jazz", onChange, loading: true }));

    expect(screen.getByLabelText("Searching")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onChange).toHaveBeenCalledWith("");
  });
});
