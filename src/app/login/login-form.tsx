"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import { entrar, type EstadoLogin } from "./actions";

const estadoInicial: EstadoLogin = {};

function BotaoEntrar() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className="button-primary"
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? "Entrando..." : "Entrar"}
    </button>
  );
}

export function FormularioLogin() {
  const [estado, action] = useActionState(entrar, estadoInicial);

  return (
    <form action={action} noValidate>
      {estado.erro ? (
        <div className="alert-error" role="alert">
          {estado.erro}
        </div>
      ) : null}

      <div className="form-field">
        <label htmlFor="email">E-mail</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="você@clinica.com.br"
          required
          autoFocus
        />
      </div>

      <div className="form-field">
        <label htmlFor="senha">Senha</label>
        <input
          id="senha"
          name="senha"
          type="password"
          autoComplete="current-password"
          placeholder="Sua senha"
          required
        />
      </div>

      <BotaoEntrar />
    </form>
  );
}
