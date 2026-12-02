"use client";

import * as React from "react";
import { Calendar as CalendarIcon } from "lucide-react";
import { ptBR } from "react-day-picker/locale";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

// Parse YYYY-MM-DD como data local (sem conversão de fuso).
// new Date("2026-12-01") é UTC midnight; em America/Sao_Paulo vira 30/11 21:00.
function isoParaData(iso: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return undefined;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function dataParaIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dia}`;
}

function formatarPtBr(d: Date): string {
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export type DatePickerProps = {
  value?: string;
  onChange?: (iso: string) => void;
  name?: string;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  min?: string;
  max?: string;
  className?: string;
  required?: boolean;
  "aria-label"?: string;
};

export function DatePicker({
  value = "",
  onChange,
  name,
  id,
  disabled,
  placeholder = "dd/mm/aaaa",
  min,
  max,
  className,
  required,
  "aria-label": ariaLabel,
}: DatePickerProps) {
  const [aberto, setAberto] = React.useState(false);
  const data = isoParaData(value);
  const dataMin = min ? isoParaData(min) : undefined;
  const dataMax = max ? isoParaData(max) : undefined;

  function selecionar(d: Date | undefined) {
    const iso = d ? dataParaIso(d) : "";
    onChange?.(iso);
    setAberto(false);
  }

  return (
    <>
      {name ? <input type="hidden" name={name} value={value} required={required} /> : null}
      <Popover open={aberto} onOpenChange={setAberto}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            id={id}
            disabled={disabled}
            aria-label={ariaLabel ?? placeholder}
            className={cn(
              "h-9 w-full justify-start gap-2 font-normal",
              !data && "text-muted-foreground",
              className,
            )}
          >
            <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{data ? formatarPtBr(data) : placeholder}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto min-w-[17rem] p-0" align="start">
          <Calendar
            mode="single"
            selected={data}
            onSelect={selecionar}
            locale={ptBR}
            captionLayout="dropdown"
            defaultMonth={data ?? dataMax ?? new Date()}
            startMonth={dataMin}
            endMonth={dataMax}
            disabled={
              dataMin || dataMax
                ? (d) =>
                    (dataMin ? d < dataMin : false) ||
                    (dataMax ? d > dataMax : false)
                : undefined
            }
            autoFocus
          />
        </PopoverContent>
      </Popover>
    </>
  );
}

export type DateTimePickerProps = {
  value?: string; // "YYYY-MM-DDTHH:mm"
  onChange?: (v: string) => void;
  name?: string;
  id?: string;
  disabled?: boolean;
  min?: string;
  max?: string;
  className?: string;
  required?: boolean;
};

export function DateTimePicker({
  value = "",
  onChange,
  name,
  id,
  disabled,
  min,
  max,
  className,
  required,
}: DateTimePickerProps) {
  const [dataParte, horaParte] = React.useMemo(() => {
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(value);
    return m ? [m[1], m[2]] : ["", ""];
  }, [value]);

  function atualizar(d: string, h: string) {
    if (d && h) onChange?.(`${d}T${h}`);
    else if (d) onChange?.(`${d}T${h || "08:00"}`);
    else onChange?.("");
  }

  const minData = min?.slice(0, 10);
  const maxData = max?.slice(0, 10);

  return (
    <>
      {name ? (
        <input type="hidden" name={name} value={value} required={required} />
      ) : null}
      <div className={cn("flex gap-2", className)}>
        <DatePicker
          id={id}
          value={dataParte}
          onChange={(d) => atualizar(d, horaParte)}
          disabled={disabled}
          min={minData}
          max={maxData}
          className="flex-1"
        />
        <Input
          type="time"
          value={horaParte}
          onChange={(e) => atualizar(dataParte, e.target.value)}
          disabled={disabled}
          step={300}
          className="w-28"
          aria-label="Horário"
        />
      </div>
    </>
  );
}
