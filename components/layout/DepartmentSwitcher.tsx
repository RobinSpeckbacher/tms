"use client";

import Dropdown from "@mui/joy/Dropdown";
import ListDivider from "@mui/joy/ListDivider";
import Menu from "@mui/joy/Menu";
import MenuButton from "@mui/joy/MenuButton";
import MenuItem from "@mui/joy/MenuItem";
import { Building2, Check, ChevronDown } from "lucide-react";
import { useDepartment } from "@/components/providers/DepartmentProvider";
import { ALL_DEPARTMENTS } from "@/lib/permissions";

const ALL_LABEL = "Alle Abteilungen";

function CurrentDepartment({ name }: { name: string }) {
  return (
    <>
      <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[11px] leading-tight text-slate-400">
          Abteilung
        </span>
        <span className="block truncate text-sm font-medium leading-tight text-white">
          {name}
        </span>
      </span>
    </>
  );
}

export function DepartmentSwitcher() {
  const { access, scope, setScope } = useDepartment();
  const { departments, isAdmin } = access;

  if (departments.length === 0) return null;
  if (departments.length === 1 && scope !== ALL_DEPARTMENTS)
    return (
      <div className="flex w-full items-center gap-2.5 rounded-md px-3 py-2">
        <CurrentDepartment name={departments[0].name} />
      </div>
    );

  const options = [
    ...(isAdmin ? [{ id: ALL_DEPARTMENTS, name: ALL_LABEL, isReadOnly: false }] : []),
    ...departments.map((d) => ({
      id: d.id,
      name: d.name,
      isReadOnly: d.permission === "READ",
    })),
  ];
  const current = options.find((option) => option.id === scope);

  return (
    <Dropdown>
      <MenuButton
        variant="plain"
        aria-label={`Abteilung wechseln, aktuell ${current?.name ?? ""}`}
        endDecorator={<ChevronDown className="h-4 w-4 text-slate-400" />}
        sx={{
          width: "100%",
          gap: 1.25,
          px: 1.5,
          py: 1,
          borderRadius: "6px",
          bgcolor: "#1e293b",
          border: "1px solid #334155",
          "&:hover, &[aria-expanded='true']": { bgcolor: "#334155" },
        }}
      >
        <CurrentDepartment name={current?.name ?? ""} />
      </MenuButton>
      <Menu
        size="sm"
        placement="bottom-start"
        sx={{ width: 232, maxHeight: 360, overflow: "auto", zIndex: 1300 }}
      >
        {options.map((option) => [
          <MenuItem
            key={option.id}
            selected={option.id === scope}
            onClick={() => setScope(option.id)}
          >
            <span className="min-w-0 flex-1 truncate">{option.name}</span>
            {option.isReadOnly && (
              <span className="text-[11px] text-slate-500">Lesen</span>
            )}
            {option.id === scope && <Check className="h-3.5 w-3.5 text-blue-600" />}
          </MenuItem>,
          option.id === ALL_DEPARTMENTS && <ListDivider key="divider" />,
        ])}
      </Menu>
    </Dropdown>
  );
}
