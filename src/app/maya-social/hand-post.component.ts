import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, inject, signal } from '@angular/core';

import { NotificationService } from '../services/notification.service';
import { ChannelResult, MayaSocialApi, Post, apiError } from './api';
import { IconComponent } from './icon.component';

/** Where Ty posts it (the API can't, until LinkedIn approves the Pages app). */
export const TALIFERRO_TECH_PAGE_URL = 'https://www.linkedin.com/company/taliferro-tech/';

/**
 * A LinkedIn calendar post waiting for Ty to post it on the Taliferro Tech Page
 * himself (Ty, 2026-12-02; backend mayaSocial/publish.js "manual" rows): copy the
 * caption, download the image, open the Page, then Mark posted. In the post drawer
 * and on Today.
 */
@Component( {
  selector: 'ms-hand-post',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: grid; gap: 10px; }
    .why { margin: 0; font-size: 13px; line-height: 1.5; color: var(--muted); }
    .buttons { display: flex; flex-wrap: wrap; gap: 8px; }
    .link { display: grid; gap: 6px; }
    .link label { font-size: 12px; font-weight: 700; color: var(--muted); }
  `],
  template: `
    <p class="why">LinkedIn hasn’t approved posting to the Taliferro Tech Page yet, so this one is yours to post: copy the caption, download the image, post it on the Page, then mark it posted.</p>
    <div class="buttons">
      <button type="button" class="ms-btn ms-btn--primary ms-btn--36" data-testid="hand-post-copy" (click)="copy()">{{ copied() ? 'Copied' : 'Copy caption' }}</button>
      @if (imageUrl) {
        <button type="button" class="ms-btn ms-btn--bg ms-btn--36" data-testid="hand-post-download" [disabled]="downloading()" (click)="download()">Download image</button>
      }
      <a class="ms-btn ms-btn--bg ms-btn--36" [href]="pageUrl" target="_blank" rel="noopener">Open the Page <ms-icon name="arrow-up-right" [size]="12" /></a>
    </div>
    <div class="link">
      <label [attr.for]="'hand-post-url-' + post.id">Link to your LinkedIn post (optional)</label>
      <input class="ms-input" [id]="'hand-post-url-' + post.id" placeholder="https://www.linkedin.com/feed/update/…" #url />
    </div>
    <div class="buttons">
      <button type="button" class="ms-btn ms-btn--primary ms-btn--36" data-testid="hand-post-done" [disabled]="busy()" (click)="markPosted(url.value)"><ms-icon name="check" [size]="13" [stroke]="3" />Mark posted</button>
      <button type="button" class="ms-btn ms-btn--36" [disabled]="busy()" (click)="skip()">Skip it</button>
    </div>
  `,
} )
export class HandPostComponent implements OnChanges {
  @Input( { required: true } ) post!: Post;
  @Input( { required: true } ) row!: ChannelResult;
  @Output() readonly changed = new EventEmitter<Post>();

  private readonly api = inject( MayaSocialApi );
  private readonly notifications = inject( NotificationService );

  readonly pageUrl = TALIFERRO_TECH_PAGE_URL;
  readonly copied = signal( false );
  readonly downloading = signal( false );
  readonly busy = signal( false );
  caption = '';
  imageUrl = '';

  ngOnChanges (): void {
    this.caption = this.row?.content || [this.post?.title, this.post?.body].filter( Boolean ).join( '\n\n' );
    this.imageUrl = this.post?.image?.status === 'ready' ? this.post.image.url || '' : '';
  }

  async copy (): Promise<void> {
    try {
      await navigator.clipboard.writeText( this.caption );
      this.copied.set( true );
      setTimeout( () => this.copied.set( false ), 2000 );
    } catch {
      this.notifications.show( 'Couldn’t copy', 'Select the caption in the post and copy it yourself.', 'error' );
    }
  }

  /** Saves the image as a file; if the browser won't fetch it (another site), opens it to save from there. */
  async download (): Promise<void> {
    this.downloading.set( true );
    try {
      const response = await fetch( this.imageUrl );
      if ( !response.ok ) throw new Error( String( response.status ) );
      const blob = await response.blob();
      const href = URL.createObjectURL( blob );
      const a = document.createElement( 'a' );
      a.href = href;
      a.download = `${ ( this.post.title || 'post' ).replace( /[^\w-]+/g, '-' ).replace( /^-+|-+$/g, '' ).slice( 0, 60 ) || 'post' }.${ ( blob.type.split( '/' )[1] || 'png' ).replace( 'jpeg', 'jpg' ) }`;
      document.body.appendChild( a );
      a.click();
      a.remove();
      setTimeout( () => URL.revokeObjectURL( href ), 10000 );
    } catch {
      window.open( this.imageUrl, '_blank', 'noopener' );
    } finally {
      this.downloading.set( false );
    }
  }

  markPosted ( url: string ): void {
    this.act( this.api.channelAction( this.post.id, this.row.channel, 'mark-posted', url.trim() ), 'Marked posted', 'It’s off your list.' );
  }

  skip (): void {
    this.act( this.api.channelAction( this.post.id, this.row.channel, 'skip' ), 'Skipped', 'It won’t go on the Page.' );
  }

  private act ( request: ReturnType<MayaSocialApi['channelAction']>, title: string, text: string ): void {
    this.busy.set( true );
    request.subscribe( {
      next: ( post ) => {
        this.busy.set( false );
        this.notifications.show( title, text, 'success' );
        this.changed.emit( post );
      },
      error: ( error ) => {
        this.busy.set( false );
        this.notifications.show( 'That didn’t work', apiError( error ).message || 'Try again in a moment.', 'error' );
      },
    } );
  }
}
