/**
 * Notas Theme - Checklist blocks (editor)
 *
 * notas/checklist holds notas/checklist-item blocks. Each item stores its
 * text, whether it's ticked, and a short uid the front end uses to tick it.
 * Plain script, no build step: uses the wp.* globals.
 *
 * @package Notas
 */

( function ( blocks, blockEditor, element, i18n, data, components ) {
	'use strict';

	const el = element.createElement;
	const { __ } = i18n;
	const { createBlock } = blocks;
	const { useBlockProps, useInnerBlocksProps, RichText, BlockControls } = blockEditor;
	const { ToolbarGroup, ToolbarButton } = components;
	const { useSelect, useDispatch } = data;

	function makeUid() {
		return Math.random().toString( 36 ).slice( 2, 8 ) + Date.now().toString( 36 ).slice( -4 );
	}

	function checklistFrom( items ) {
		return createBlock(
			'notas/checklist',
			{},
			items.map( ( item ) => createBlock( 'notas/checklist-item', item ) )
		);
	}

	/*
	 * The circle, shared with the front end's markup (see checklist-item/render.php).
	 * Kept out of the tab order in the editor so new items focus their text;
	 * keyboard users tick from the toolbar or with Shift+Cmd+U, as in Notes.
	 */
	function Check( { checked, onChange } ) {
		return el(
			'label',
			{ className: 'wp-block-notas-checklist-item__check', contentEditable: false },
			el( 'input', {
				type: 'checkbox',
				className: 'wp-block-notas-checklist-item__box',
				checked: !! checked,
				tabIndex: -1,
				onChange: ( event ) => onChange( event.target.checked ),
				'aria-label': __( 'Done', 'notas' ),
			} ),
			el( 'span', { className: 'wp-block-notas-checklist-item__mark', 'aria-hidden': true } )
		);
	}

	blocks.registerBlockType( 'notas/checklist', {
		edit() {
			const innerBlocksProps = useInnerBlocksProps( useBlockProps(), {
				allowedBlocks: [ 'notas/checklist-item' ],
				template: [ [ 'notas/checklist-item' ] ],
			} );
			return el( 'ul', innerBlocksProps );
		},

		save() {
			return el( 'ul', useInnerBlocksProps.save( useBlockProps.save() ) );
		},

		transforms: {
			from: [
				// Markdown-style shortcuts at the start of a paragraph: "[ ] " or "[x] "
				...[ '[]', '[ ]', '[x]', '[X]' ].map( ( prefix ) => ( {
					type: 'prefix',
					prefix,
					transform: ( content ) =>
						checklistFrom( [ { content, checked: prefix.toLowerCase() === '[x]' } ] ),
				} ) ),
				{
					type: 'block',
					blocks: [ 'core/list' ],
					transform: ( attributes, innerBlocks ) =>
						checklistFrom(
							innerBlocks.map( ( item ) => ( { content: item.attributes.content } ) )
						),
				},
				{
					type: 'block',
					blocks: [ 'core/paragraph' ],
					isMultiBlock: true,
					transform: ( paragraphs ) =>
						checklistFrom( paragraphs.map( ( p ) => ( { content: p.content } ) ) ),
				},
			],
			to: [
				{
					type: 'block',
					blocks: [ 'core/list' ],
					transform: ( attributes, innerBlocks ) =>
						createBlock(
							'core/list',
							{},
							innerBlocks.map( ( item ) =>
								createBlock( 'core/list-item', { content: item.attributes.content } )
							)
						),
				},
			],
		},
	} );

	blocks.registerBlockType( 'notas/checklist-item', {
		edit( { attributes, setAttributes, clientId, mergeBlocks, onReplace } ) {
			const { content, checked, uid } = attributes;

			// A copied or split item arrives with the same uid as the one before it
			const isDuplicate = useSelect(
				( select ) => {
					if ( ! uid ) {
						return false;
					}
					const editor = select( 'core/block-editor' );
					for ( const id of editor.getClientIdsWithDescendants() ) {
						if ( id === clientId ) {
							return false;
						}
						if (
							editor.getBlockName( id ) === 'notas/checklist-item' &&
							editor.getBlockAttributes( id ).uid === uid
						) {
							return true;
						}
					}
					return false;
				},
				[ uid, clientId ]
			);

			element.useEffect( () => {
				if ( ! uid ) {
					setAttributes( { uid: makeUid() } );
				} else if ( isDuplicate ) {
					setAttributes( { uid: makeUid(), checked: false } );
				}
			}, [ uid, isDuplicate ] );

			const { getBlockRootClientId, getBlockOrder, getBlockIndex } = useSelect(
				( select ) => select( 'core/block-editor' ),
				[]
			);
			const { removeBlock, insertBlock, replaceBlock, selectBlock } = useDispatch( 'core/block-editor' );

			// Enter on an empty last item leaves the checklist, as in Notes.
			// Shift+Cmd+U ticks the item.
			function onKeyDownCapture( event ) {
				if (
					event.key.toLowerCase() === 'u' &&
					event.shiftKey &&
					( event.metaKey || event.ctrlKey ) &&
					! event.altKey
				) {
					event.preventDefault();
					event.stopPropagation();
					setAttributes( { checked: ! checked } );
					return;
				}
				if ( event.key !== 'Enter' || event.shiftKey || ( content && content.toString() !== '' ) ) {
					return;
				}
				const listId = getBlockRootClientId( clientId );
				const order = getBlockOrder( listId );
				if ( order[ order.length - 1 ] !== clientId ) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();

				const paragraph = createBlock( 'core/paragraph' );
				if ( order.length === 1 ) {
					replaceBlock( listId, paragraph );
				} else {
					removeBlock( clientId, false );
					insertBlock(
						paragraph,
						getBlockIndex( listId ) + 1,
						getBlockRootClientId( listId )
					);
				}
				selectBlock( paragraph.clientId );
			}

			const blockProps = useBlockProps( {
				className: checked ? 'is-checked' : undefined,
				onKeyDownCapture,
			} );

			return el(
				'li',
				blockProps,
				el(
					BlockControls,
					{ group: 'block' },
					el(
						ToolbarGroup,
						null,
						el( ToolbarButton, {
							icon: checked ? 'yes-alt' : 'marker',
							label: checked ? __( 'Mark as not done', 'notas' ) : __( 'Mark as done', 'notas' ),
							shortcut: __( 'Shift+Cmd+U', 'notas' ),
							isPressed: !! checked,
							onClick: () => setAttributes( { checked: ! checked } ),
						} )
					)
				),
				el( Check, {
					checked,
					onChange: ( value ) => setAttributes( { checked: value } ),
				} ),
				el( RichText, {
					tagName: 'span',
					className: 'wp-block-notas-checklist-item__text',
					identifier: 'content',
					value: content,
					onChange: ( value ) => setAttributes( { content: value } ),
					onMerge: mergeBlocks,
					onReplace,
					onRemove: () => onReplace( [] ),
					placeholder: __( 'To-do', 'notas' ),
					'aria-label': __( 'Checklist item', 'notas' ),
				} )
			);
		},

		save( { attributes } ) {
			return el(
				'li',
				useBlockProps.save( { className: attributes.checked ? 'is-checked' : undefined } ),
				el( RichText.Content, {
					tagName: 'span',
					className: 'wp-block-notas-checklist-item__text',
					value: attributes.content,
				} )
			);
		},

		merge( attributes, attributesToMerge ) {
			return {
				content: ( attributes.content || '' ) + ( attributesToMerge.content || '' ),
			};
		},
	} );
} )( window.wp.blocks, window.wp.blockEditor, window.wp.element, window.wp.i18n, window.wp.data, window.wp.components );
