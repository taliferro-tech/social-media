import { DOCUMENT } from '@angular/common';
import { EnvironmentProviders, inject, provideEnvironmentInitializer } from '@angular/core';
import { NavigationEnd, Router, TitleStrategy } from '@angular/router';
import { filter } from 'rxjs/operators';

/**
 * Keeps <link rel="canonical"> pointing at the page being shown.
 *
 * index.html ships the site's home URL as the canonical, so without this
 * every page tells Google it's a duplicate of the home page ("Alternate page
 * with proper canonical tag" in Search Console). The site's origin is read
 * from that index.html tag, so this behaves the same in the browser and
 * when pages are prerendered. Query strings and fragments are dropped, so
 * ?ref= and other tracking parameters never become separate pages.
 */
export function provideCanonicalUrl (): EnvironmentProviders {
  return provideEnvironmentInitializer( () => {
    const document = inject( DOCUMENT );
    const router = inject( Router );
    const titles = inject( TitleStrategy );

    const link = document.querySelector<HTMLLinkElement>( 'link[rel="canonical"]' );
    const href = link?.getAttribute( 'href' ) || '';
    let origin = '';
    try {
      origin = new URL( href ).origin;
    } catch {
      return;
    }

    router.events
      .pipe( filter( ( event ): event is NavigationEnd => event instanceof NavigationEnd ) )
      .subscribe( ( event ) => {
        const path = event.urlAfterRedirects.split( /[?#]/ )[0] || '/';
        const url = `${ origin }${ path }`;
        link!.setAttribute( 'href', url );
        // The router sets <title> after NavigationEnd, so ask it for the
        // route's title; pages that set their own (About, Help) already have.
        const title = titles.buildTitle( router.routerState.snapshot ) || document.title;
        syncShareTags( document, url, title );
      } );
  } );
}

/**
 * Link previews (LinkedIn, Slack, X, iMessage) read og:* and twitter:*, not
 * <title> or the meta description. index.html ships the home page's values,
 * so without this a shared /compare/synthesia link showed the home card.
 * By NavigationEnd the page's description (set in its constructor) is in
 * place, so copy it and the title across.
 */
function syncShareTags ( document: Document, url: string, title: string ): void {
  const set = ( selector: string, content: string ): void => {
    if ( content ) document.head.querySelector( selector )?.setAttribute( 'content', content );
  };
  const description = document.head.querySelector( 'meta[name="description"]' )?.getAttribute( 'content' ) || '';

  set( 'meta[property="og:url"]', url );
  set( 'meta[property="og:title"]', title );
  set( 'meta[name="twitter:title"]', title );
  set( 'meta[property="og:description"]', description );
  set( 'meta[name="twitter:description"]', description );
}
