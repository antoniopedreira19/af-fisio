"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { toast } from "sonner";
import {
  Building2,
  MapPin,
  Phone,
  Stethoscope,
  Upload,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  FormActions,
  FormCard,
  FormCardBody,
  FormCardHeader,
  FormHint,
  FormSection,
  FormSectionDivider,
} from "@/components/shell/form-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ConfiguracaoClinica } from "@/modules/clinic-config/domain/configuracao-types";
import { atualizarConfiguracaoClinica } from "@/modules/clinic-config/server/configuracao-actions";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const TIPOS_LOGO_ACEITOS = "image/png,image/jpeg,image/webp";

function urlPublicaDaLogo(path: string | null): string | null {
  if (!path) return null;
  const supabase = createSupabaseBrowserClient();
  const { data } = supabase.storage.from("branding").getPublicUrl(path);
  return data?.publicUrl ?? null;
}

export function FormularioClinica({ config }: { config: ConfiguracaoClinica }) {
  const [pending, startTransition] = useTransition();
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [atualizadoEm, setAtualizadoEm] = useState(config.atualizado_em);
  const [logoPreview, setLogoPreview] = useState<string | null>(
    urlPublicaDaLogo(config.logo_storage_path),
  );
  const [logoRemovida, setLogoRemovida] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast.error("Logo deve ter no máximo 1MB.");
      return;
    }
    setLogoPreview(URL.createObjectURL(file));
    setLogoRemovida(false);
  }

  function handleRemoverLogo() {
    setLogoPreview(null);
    setLogoRemovida(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleSubmit(formData: FormData) {
    setErros({});
    // Se o usuário removeu a logo, zeramos o path
    if (logoRemovida) {
      formData.set("logo_storage_path", "");
    } else {
      formData.set("logo_storage_path", config.logo_storage_path ?? "");
    }
    formData.set("atualizado_em", atualizadoEm);
    startTransition(async () => {
      const r = await atualizarConfiguracaoClinica(formData);
      if (r.ok) {
        toast.success("Configuração da clínica salva.");
        setAtualizadoEm(r.dados.atualizado_em);
        setLogoRemovida(false);
        if (r.dados.logo_storage_path) {
          setLogoPreview(urlPublicaDaLogo(r.dados.logo_storage_path));
        } else {
          setLogoPreview(null);
        }
        if (fileInputRef.current) fileInputRef.current.value = "";
      } else {
        if (r.detalhes) setErros(r.detalhes);
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <form action={handleSubmit} noValidate>
      <FormCard max="lg">
        <FormCardHeader
          icone={Building2}
          titulo="Identidade da clínica"
          descricao="Dados que aparecem nos PDFs e documentos oficiais."
        />
        <FormCardBody>
          <FormSection
            icone={Building2}
            titulo="Identificação"
            descricao="Nome e CNPJ aparecem no cabeçalho de todo PDF gerado."
          >
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="nome_fantasia">
                  Nome fantasia <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="nome_fantasia"
                  name="nome_fantasia"
                  defaultValue={config.nome_fantasia ?? ""}
                  required
                />
                {erros.nome_fantasia ? (
                  <p className="text-sm text-destructive">
                    {erros.nome_fantasia[0]}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cnpj">CNPJ</Label>
                <Input
                  id="cnpj"
                  name="cnpj"
                  defaultValue={config.cnpj ?? ""}
                  placeholder="00.000.000/0000-00"
                />
                {erros.cnpj ? (
                  <p className="text-sm text-destructive">{erros.cnpj[0]}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Logo</Label>
              <div className="flex items-start gap-4">
                <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-muted/40">
                  {logoPreview ? (
                    <Image
                      src={logoPreview}
                      alt="Logo da clínica"
                      width={96}
                      height={96}
                      className="size-full object-contain"
                      unoptimized
                    />
                  ) : (
                    <Upload className="size-6 text-muted-foreground" />
                  )}
                </div>
                <div className="space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    name="logo"
                    accept={TIPOS_LOGO_ACEITOS}
                    onChange={handleLogoChange}
                    className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-sm file:text-primary hover:file:bg-primary/15"
                  />
                  <FormHint>PNG, JPG ou WEBP, até 1MB.</FormHint>
                  {logoPreview ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoverLogo}
                    >
                      <X className="mr-1 size-4" /> Remover logo
                    </Button>
                  ) : null}
                  {erros.logo ? (
                    <p className="text-sm text-destructive">{erros.logo[0]}</p>
                  ) : null}
                </div>
              </div>
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={MapPin}
            titulo="Endereço"
            descricao="Opcional — aparece no cabeçalho do PDF se preenchido."
          >
            <div className="grid gap-3 sm:grid-cols-[3fr_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="endereco_logradouro">Logradouro</Label>
                <Input
                  id="endereco_logradouro"
                  name="endereco_logradouro"
                  defaultValue={config.endereco_logradouro ?? ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endereco_numero">Número</Label>
                <Input
                  id="endereco_numero"
                  name="endereco_numero"
                  defaultValue={config.endereco_numero ?? ""}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="endereco_complemento">Complemento</Label>
                <Input
                  id="endereco_complemento"
                  name="endereco_complemento"
                  defaultValue={config.endereco_complemento ?? ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endereco_bairro">Bairro</Label>
                <Input
                  id="endereco_bairro"
                  name="endereco_bairro"
                  defaultValue={config.endereco_bairro ?? ""}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="endereco_cidade">Cidade</Label>
                <Input
                  id="endereco_cidade"
                  name="endereco_cidade"
                  defaultValue={config.endereco_cidade ?? ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endereco_uf">UF</Label>
                <Input
                  id="endereco_uf"
                  name="endereco_uf"
                  maxLength={2}
                  defaultValue={config.endereco_uf ?? ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endereco_cep">CEP</Label>
                <Input
                  id="endereco_cep"
                  name="endereco_cep"
                  placeholder="00000-000"
                  defaultValue={config.endereco_cep ?? ""}
                />
              </div>
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={Phone}
            titulo="Contato"
            descricao="Telefone e e-mail institucionais."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="telefone">Telefone</Label>
                <Input
                  id="telefone"
                  name="telefone"
                  defaultValue={config.telefone ?? ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  defaultValue={config.email ?? ""}
                />
              </div>
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={Stethoscope}
            titulo="Responsável técnico"
            descricao="Profissional e registro CREFITO que respondem pela clínica."
          >
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="responsavel_tecnico_nome">
                  Nome <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="responsavel_tecnico_nome"
                  name="responsavel_tecnico_nome"
                  defaultValue={config.responsavel_tecnico_nome ?? ""}
                  required
                />
                {erros.responsavel_tecnico_nome ? (
                  <p className="text-sm text-destructive">
                    {erros.responsavel_tecnico_nome[0]}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="responsavel_tecnico_crefito">
                  CREFITO <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="responsavel_tecnico_crefito"
                  name="responsavel_tecnico_crefito"
                  defaultValue={config.responsavel_tecnico_crefito ?? ""}
                  placeholder="Ex: 12345-F"
                  required
                />
                {erros.responsavel_tecnico_crefito ? (
                  <p className="text-sm text-destructive">
                    {erros.responsavel_tecnico_crefito[0]}
                  </p>
                ) : null}
              </div>
            </div>
          </FormSection>

          <FormActions>
            <Button type="submit" disabled={pending}>
              {pending ? "Salvando..." : "Salvar configuração"}
            </Button>
          </FormActions>
        </FormCardBody>
      </FormCard>
    </form>
  );
}
