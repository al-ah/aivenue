import styled from "styled-components";

/** Shared fixed-size layout for icon buttons in the input toolbar */
export const toolbarIconButtonClass =
  "box-border flex h-[18px] min-w-[22px] shrink-0 items-center justify-center border-0 px-1 !py-0 leading-none";

const HoverItem = styled.span<{ isActive?: boolean; px?: number }>`
  padding: 0 ${(props) => props.px ?? 4}px;
  padding-top: 2px;
  padding-bottom: 2px;
  cursor: pointer;
  transition:
    color 200ms,
    background-color 200ms,
    box-shadow 200ms;
`;

export default HoverItem;
