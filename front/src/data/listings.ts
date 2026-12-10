import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { Listing, ListingStatus, MyListing } from "./types";

/** Sample content, standing in for author-written text. Not translated. */
/*export const LISTINGS: readonly Listing[] = [
  {
    id: "companionship",
    kind: "offer",
    mode: "inPerson",
    title: "Acompaño a gestiones y consultas médicas",
    summary:
      "Tomo notas, pregunto lo que haga falta y te lo explico luego con calma.",
    byline: "[Nombre] · [Barrio]",
    hours: "1 h",
  },
  {
    id: "phone-lessons",
    kind: "request",
    mode: "remote",
    title: "Alguien con paciencia que me enseñe el móvil",
    summary:
      "Videollamadas, fotos y la app del banco. Puedo devolverlo cosiendo.",
    byline: "[Nombre] · [Barrio]",
    hours: "1 h",
  },
  {
    id: "bike-repair",
    kind: "offer",
    mode: "both",
    title: "Reparo bicicletas y enseño a hacerlo",
    summary: "Frenos, cambios y ruedas. Las piezas las pagas tú aparte.",
    byline: "[Nombre] · [Barrio]",
    hours: "1 h + material",
  },
  {
    id: "small-move",
    kind: "request",
    mode: "inPerson",
    title: "Dos manos para una mudanza pequeña",
    summary:
      "Un tercer piso sin ascensor, sábado por la mañana, unas tres horas.",
    byline: "[Nombre] · [Barrio]",
    hours: "3 h",
  },
  {
    id: "interview-prep",
    kind: "offer",
    mode: "remote",
    title: "Reviso tu currículum y ensayamos la entrevista",
    summary: "Una hora de repaso y otra de simulacro, por videollamada.",
    byline: "[Nombre] · remoto",
    hours: "2 h",
  },
  {
    id: "dog-walking",
    kind: "offer",
    mode: "inPerson",
    title: "Paseo perros entre semana por la mañana",
    summary:
      "De lunes a jueves, entre las 9 y las 11. Perros de cualquier tamaño.",
    byline: "[Nombre] · [Barrio]",
    hours: "1 h",
  },
];*/

export async function getListingsPaged(page: number, pageSize: number): Promise<Listing[]> {
  const response = await fetch(
    `${process.env.BACKEND_URL}/listing/search?page=${page}&pageSize=${pageSize}`,
    {
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    console.log("Error while fetching listings: ", response.statusText);
    notFound();
  }

  return (await response.json()).list;
}

export async function getListingById(id: number): Promise<Listing> {
  const response = await fetch(
    `${process.env.BACKEND_URL}/listing/${id}`,
    {
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    console.log("Error while fetching listings: ", response.statusText);
    notFound();
  }

  return response.json();
}

/** `null` means there is no valid session, so the caller should send the user to sign in. */
export async function getMyListings(
  status?: ListingStatus,
): Promise<MyListing[] | null> {
  const token = (await cookies()).get("accessToken")?.value;

  if (!token) {
    return null;
  }

  const query = new URLSearchParams({ page: "1", pageSize: "20" });

  if (status) {
    query.set("status", status);
  }

  const response = await fetch(
    `${process.env.BACKEND_URL}/listing/mine?${query}`,
    {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    },
  );

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    console.log("Error while fetching my listings: ", response.statusText);
    notFound();
  }

  return (await response.json()).list;
}
